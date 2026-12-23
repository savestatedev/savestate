/**
 * Stripe Webhook Handler
 *
 * Deployed as a Vercel serverless function at /api/webhook.
 * Handles subscription lifecycle events from Stripe.
 *
 * Events handled:
 * - checkout.session.completed / checkout.session.async_payment_succeeded
 *   → Create account + send API key after payment
 *   (and, for agent claims, attach the secret to GET /v1/keys/claims/:id)
 * - checkout.session.async_payment_failed / checkout.session.expired → End polling for unpaid claims
 * - customer.subscription.updated → Update tier/status
 * - customer.subscription.deleted → Downgrade to free
 * - invoice.paid / invoice.payment_succeeded → Restore an existing subscription after payment recovery
 * - invoice.payment_failed → Mark as past_due
 *
 * Fulfillment is ONLY via this signed webhook. success_url must not mint keys.
 * Idempotent on Stripe checkout session.id.
 */

import { buffer } from 'node:stream/consumers';

import type { VercelRequest, VercelResponse } from '@vercel/node';
import type Stripe from 'stripe';
import {
  initDb,
  claimWelcomeEmail,
  finishWelcomeEmail,
  createAccount,
  updateSubscriptionStatus,
  hasFreeSubscription,
  getKeyClaim,
  getKeyClaimBySessionId,
  isCheckoutSessionProcessed,
  markCheckoutSessionProcessed,
  expirePendingKeyClaim,
  markKeyClaimProcessing,
  issueKeyClaim,
} from './lib/db.js';
import { sendEmail, welcomeEmailHtml } from './lib/email.js';
import { CLAIM_TTL_MS } from './lib/pro-checkout.js';
import { getStripe } from './lib/stripe-client.js';

/** Map existing live Payment Link price IDs to tiers. Agent checkouts use price_data and fall through to pro. */
const PRICE_TO_TIER: Record<string, 'pro' | 'team'> = {
  'price_1SuN4PEJ7b5sfPTDks7Q6SHO': 'pro',   // $9/mo
  'price_1SuN4PEJ7b5sfPTDmE9uHVM6': 'team',  // $29/mo
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Match checkout readiness when deployment settings include a trailing newline.
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) {
    return res.status(503).json({ error: 'Webhook is not configured' });
  }

  const sig = req.headers['stripe-signature'] as string;
  let event: Stripe.Event;

  try {
    // Stripe signs the original bytes. A UTF-8 character can span request chunks.
    const body = await buffer(req);
    event = getStripe().webhooks.constructEvent(body, sig, webhookSecret);
  } catch (err) {
    console.error('Webhook signature verification failed:', err);
    return res.status(400).json({ error: 'Invalid signature' });
  }

  // Acknowledge signed test events without changing production accounts.
  if (process.env.VERCEL_ENV === 'production' && !event.livemode) {
    return res.status(200).json({ received: true });
  }

  await initDb();

  try {
    switch (event.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded': {
        let session = event.data.object as Stripe.Checkout.Session;
        const delayed = event.type === 'checkout.session.async_payment_succeeded';
        // A retried completion replays the original unpaid snapshot even
        // when the subscription payment has settled since Checkout closed.
        let needsRefresh = !session.payment_status || (delayed && session.payment_status !== 'paid');
        if (!needsRefresh && session.payment_status === 'unpaid') {
          // A partial replay can omit every subscription hint. A stored claim
          // identifies our checkout, but only Stripe can confirm settlement.
          needsRefresh = session.mode === 'subscription'
            || (!session.mode && Boolean(session.subscription || session.payment_link
              || session.metadata?.source === 'agent_v1_keys'
              || await getKeyClaimBySessionId(session.id)));
        }
        if (needsRefresh) {
          const current = await getStripe().checkout.sessions.retrieve(session.id);
          if (delayed && current.payment_status !== 'paid') throw new Error('Delayed payment not yet confirmed');
          if (!current.payment_status) throw new Error('Missing Checkout payment status');
          // A payment refresh can return null for IDs already on the signed event.
          current.customer ??= session.customer;
          current.subscription ??= session.subscription;

          // A null link on refresh must not erase proof of the original purchase.
          const signedLink = session.payment_link;
          const signedDetailsEmail = session.customer_details?.email;
          const signedPrefill = session.customer_email;
          // Inline Pro prices have no fixed ID. Keep the signed source when
          // the payment refresh omits it, while honoring any updated fields.
          session = {
            ...session,
            ...current,
            metadata: { ...session.metadata, ...current.metadata },
          };
          // The address collected at Checkout outranks a prefill from either snapshot.
          session.customer_email = signedDetailsEmail || session.customer_email || signedPrefill;
          if (signedLink && !session.payment_link) session.payment_link = signedLink;
        }
        // Delayed payment methods can complete Checkout before funds clear.
        if (session.payment_status === 'paid') await fulfillCheckoutSession(session, needsRefresh);
        break;
      }

      case 'checkout.session.expired': {
        await expirePendingKeyClaim(event.data.object.id, 'expired');
        break;
      }

      case 'checkout.session.async_payment_failed': {
        await expirePendingKeyClaim(event.data.object.id, 'payment_failed');
        break;
      }

      case 'customer.subscription.updated': {
        const subscription = event.data.object as Stripe.Subscription;
        await handleSubscriptionUpdated(subscription);
        break;
      }

      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription;
        await handleSubscriptionDeleted(subscription);
        break;
      }

      case 'invoice.paid':
      case 'invoice.payment_succeeded':
      case 'invoice.payment_failed': {
        const invoice = event.data.object as Stripe.Invoice;
        // Older webhook versions put the subscription directly on the invoice.
        const subscription = invoice.parent?.subscription_details?.subscription
          ?? (invoice as Stripe.Invoice & { subscription?: string | Stripe.Subscription }).subscription;
        if (subscription) {
          await confirmPaymentStatus(
            typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id,
            typeof subscription === 'string' ? subscription : subscription.id,
            event.type === 'invoice.payment_failed' ? 'past_due' : 'active',
          );
        }
        break;
      }

      default:
        console.log(`Unhandled event type: ${event.type}`);
    }

    return res.status(200).json({ received: true });
  } catch (err) {
    console.error(`Error handling ${event.type}:`, err);
    return res.status(500).json({ error: 'Webhook handler failed' });
  }
}

// ─── Event Handlers ──────────────────────────────────────────

/**
 * Mint a Pro/Team secret after a signed payment confirmation.
 * Idempotent on session.id. Never creates a Free-tier cloud key.
 */
export async function fulfillCheckoutSession(session: Stripe.Checkout.Session, refreshed = false): Promise<void> {
  if (await isCheckoutSessionProcessed(session.id)) {
    return deliverWelcomeEmail(session.id);
  }

  // Stripe retries replay the same snapshot. Checkout may now have the
  // buyer's email even when both subscription references were already present.
  let { customer, subscription } = session;
  let email = session.customer_details?.email || session.customer_email;
  // A missing mode on a partial event does not rule out a paid subscription.
  if (session.mode === 'payment' || session.mode === 'setup') return;
  // A direct agent checkout can lose its source metadata and still carry
  // an outdated prefill. Prefer the inbox collected by Stripe on every plan.
  const missingCheckoutEmail = !refreshed && !session.customer_details?.email;
  if (!customer || !subscription || missingCheckoutEmail) {
    const current = await getStripe().checkout.sessions.retrieve(session.id);
    if (!session.mode && (current.mode === 'payment' || current.mode === 'setup')) return;
    // The same refresh can recover the purchase source for inline Pro prices
    // or the Payment Link for a hosted checkout.
    session = {
      ...session,
      payment_link: session.payment_link || current.payment_link || null,
      metadata: { ...session.metadata, ...current.metadata },
    };
    customer ??= current.customer;
    subscription ??= current.subscription;
    email = session.customer_details?.email || current.customer_details?.email
      || session.customer_email || current.customer_email;
    if (!subscription) throw new Error('Missing checkout subscription');
  }

  const subscriptionId = typeof subscription === 'string' ? subscription : subscription.id;

  // A delayed checkout for a canceled plan can overwrite the buyer's replacement
  // subscription because createAccount upgrades the existing row by email.
  const current = await getStripe().subscriptions.retrieve(subscriptionId);
  if (current.status === 'canceled') {
    await expirePendingKeyClaim(session.id, 'canceled');
    return;
  }

  // Checkout can omit the customer on both the event and its refresh.
  customer ??= current.customer;
  const customerId = typeof customer === 'string' ? customer : customer?.id;
  if (!customerId) throw new Error('Missing checkout customer');

  const tier = await resolvePaidTier(session, current);
  if (!tier) return;

  await markKeyClaimProcessing(session.id);

  // A successful response stops Stripe retries, even if the buyer never got a key.
  if (!email) {
    const customer = await getStripe().customers.retrieve(customerId);
    if (customer.deleted || !customer.email) throw new Error('Missing checkout email');
    email = customer.email;
  }

  const account = await createAccount({
    email,
    name: session.customer_details?.name || undefined,
    tier,
    stripeCustomerId: customerId,
    stripeSubscriptionId: subscriptionId,
  });

  await issueKeyClaim({
    sessionId: session.id,
    // Payment confirms the purchase, not ownership of an existing inbox.
    apiKey: account.keyCreated ? account.api_key : null,
    accountId: account.id,
    expiresAt: new Date(Date.now() + CLAIM_TTL_MS),
  });

  await markCheckoutSessionProcessed(session.id, account.id);

  await deliverWelcomeEmail(session.id);
}

async function deliverWelcomeEmail(sessionId: string): Promise<void> {
  const account = await claimWelcomeEmail(sessionId);
  if (!account) return;

  const { email, tier } = account;
  try {
    await sendEmail({
      to: email,
      subject: `Welcome to SaveState ${tier === 'team' ? 'Team' : 'Pro'} — Your API Key`,
      html: welcomeEmailHtml({
        name: account.name || undefined,
        email,
        apiKey: account.api_key,
        tier,
      }),
    });
  } catch {
    await finishWelcomeEmail(sessionId, false);
    throw new Error('Welcome email delivery failed');
  }
  await finishWelcomeEmail(sessionId, true);
}

// Stripe embeds only the first page. Checkout and later renewals must agree
// on the highest paid tier even when its price appears after that page.
async function retrieveSubscriptionWithItems(id: string): Promise<Stripe.Subscription> {
  return completeSubscriptionItems(await getStripe().subscriptions.retrieve(id));
}

async function completeSubscriptionItems(subscription: Stripe.Subscription): Promise<Stripe.Subscription> {
  const stripe = getStripe();
  const id = subscription.id;
  const { items } = subscription;
  if (!items?.has_more || subscription.status === 'canceled') return subscription;

  // Team is the highest tier. Once confirmed, later page failures must
  // not delay active buyers' keys or storage recovery.
  const active = subscription.status === 'active';
  if (active && subscriptionTier(subscription) === 'team') return subscription;

  const data = [...items.data];
  const cursor = data[data.length - 1]?.id;
  if (!cursor) throw new Error('Missing Stripe subscription item cursor');
  for await (const item of stripe.subscriptionItems.list({ subscription: id, starting_after: cursor })) {
    data.push(item);
    if (active && PRICE_TO_TIER[item.price?.id] === 'team') {
      return { ...subscription, items: { ...items, data } };
    }
  }
  return { ...subscription, items: { ...items, data, has_more: false } };
}

async function resolvePaidTier(
  session: Stripe.Checkout.Session,
  subscription: Stripe.Subscription,
): Promise<'pro' | 'team' | undefined> {
  const agentCheckout = session.metadata?.source === 'agent_v1_keys';
  // An active Team upgrade can precede fulfillment. Marking the original
  // Pro checkout processed would prevent a retry from applying that upgrade.
  if (agentCheckout && subscription.status !== 'active') return 'pro';
  const overdue = subscription.status === 'past_due' || subscription.status === 'unpaid';
  // A stored agent claim identifies the paid Pro checkout even if Stripe
  // omits its metadata. A later overdue plan may have incomplete pricing.
  if (overdue && !session.payment_link && await getKeyClaimBySessionId(session.id)) return 'pro';

  // A partial event can include all buyer details but omit the Payment Link.
  // An explicit null already rules out a link and needs no extra Stripe call.
  let paymentLink = session.payment_link;
  if (overdue && paymentLink === undefined) {
    paymentLink = (await getStripe().checkout.sessions.retrieve(session.id)).payment_link;
  }

  // Payment Links have no agent claim. A delayed webhook can see a later
  // unpaid plan change in either direction, so use the completed purchase.
  if (overdue && paymentLink) {
    let purchasedPro = false;
    let hasItems = false;
    let missingPrice = false;
    for await (const item of getStripe().checkout.sessions.listLineItems(session.id)) {
      hasItems = true;
      if (!item.price?.id) {
        missingPrice = true;
        continue;
      }
      const purchased = PRICE_TO_TIER[item.price.id];
      if (purchased === 'team') return 'team';
      if (purchased === 'pro') purchasedPro = true;
    }
    // A missing price could be Team. Finalizing Pro would block a corrected retry.
    if (purchasedPro && !missingPrice) return 'pro';
    // Other products share this account. Ignore a fully identified purchase
    // when neither Checkout nor the subscription contains a SaveState plan.
    if (hasItems && !missingPrice && subscription.items?.data
        && !missingSubscriptionPrice(subscription) && !subscriptionTier(subscription)) {
      const complete = await completeSubscriptionItems(subscription);
      if (!subscriptionTier(complete) && !missingSubscriptionPrice(complete)) return undefined;
    }
    throw new Error('Missing SaveState price on paid Payment Link');
  }

  subscription = await completeSubscriptionItems(subscription);
  const incompletePricing = missingSubscriptionPrice(subscription);
  const tier = subscriptionTier(subscription);
  // Team is the highest plan. An unpriced sibling cannot change that entitlement.
  if (subscription.status === 'active' && tier === 'team') return tier;
  if (incompletePricing) {
    throw new Error('Checkout subscription is missing its price');
  }

  if (agentCheckout) return tier ?? 'pro';

  if (overdue || tier) return tier;

  const claim = await getKeyClaimBySessionId(session.id);
  if (claim) return 'pro';

  // Inline Pro checkouts also stamp the subscription. If the claim row is
  // missing, use the renewal checks to recover email delivery for a single
  // active plan without borrowing another checkout's claim.
  if (subscription.status === 'active' && !session.payment_link && subscription.items.data.length === 1) {
    return paidPlan(subscription);
  }
  return undefined;
}

function missingSubscriptionPrice(subscription: Stripe.Subscription): boolean {
  const items = subscription.items.data;
  return !items.length || items.some(item => !item.price?.id);
}

function subscriptionTier(subscription: Stripe.Subscription): 'pro' | 'team' | undefined {
  // Other products share this Stripe account and can charge the same amount.
  // A Team upgrade can coexist with Pro. Item order must not limit paid access.
  let hasPro = false;
  for (const item of subscription.items.data) {
    const tier = PRICE_TO_TIER[item.price?.id];
    if (tier === 'team') return 'team';
    if (tier === 'pro') hasPro = true;
  }
  return hasPro ? 'pro' : undefined;
}

// Both invoice and subscription events can arrive after a successful retry.
// Let lookup failures reach the webhook handler so Stripe retries delivery.
async function confirmPaymentStatus(
  eventCustomerId: string | undefined,
  subscriptionId: string,
  status: 'active' | 'past_due' | 'unpaid' | 'trialing' | 'paused',
): Promise<void> {
  const current = await retrieveSubscriptionWithItems(subscriptionId);
  // A partial invoice can omit the customer. Keep both account identifiers
  // in the database match, even when Stripe expands the subscription customer.
  const customerId = eventCustomerId ?? (typeof current.customer === 'string'
    ? current.customer : current.customer?.id);
  if (!customerId) throw new Error('Missing subscription customer');
  if (current.status === 'active') {
    // A retried failure notification can be the first lookup after recovery.
    // Restore only recognized plans on the subscription linked at checkout.
    const tier = await paidPlan(current);
    // An unpriced item cannot raise the entitlement above a confirmed Team plan.
    if (tier !== 'team' && missingSubscriptionPrice(current)) {
      // A delayed failure may be the first evidence of recovery. Retry if
      // missing prices could hide Team or leave a linked buyer on Free.
      if (status === 'active' || tier === 'pro' ||
          (!tier && await hasFreeSubscription(customerId, subscriptionId))) {
        throw new Error('Incomplete subscription pricing during payment recovery');
      }
    }
    if (tier) await updateSubscriptionStatus(customerId, subscriptionId, 'active', tier);
    return;
  }
  if (current.status !== status) return;
  await updateSubscriptionStatus(customerId, subscriptionId, status);
}

async function handleSubscriptionUpdated(subscription: Stripe.Subscription) {
  const customerId = typeof subscription.customer === 'string'
    ? subscription.customer
    : subscription.customer.id;

  const status = subscription.status;
  // We only attach a subscription after payment. A delayed first-payment
  // snapshot must not undo activation when Stripe delivers events out of order.
  if (status === 'incomplete') return;

  // A pre-payment trial or pause can replay after paid activation.
  if (status === 'unpaid' || status === 'past_due' || status === 'trialing' || status === 'paused') {
    return confirmPaymentStatus(customerId, subscription.id, status);
  }

  // Even an unrecognized inline price can predate a paid Team upgrade.
  // Resolve the current plan before marking a previously unpaid account active.
  let tier: 'pro' | 'team' | undefined;
  if (status === 'active') {
    const current = await retrieveSubscriptionWithItems(subscription.id);
    if (current.status !== 'active') return;
    if (subscriptionTier(current) !== 'team' && missingSubscriptionPrice(current)) throw new Error('Active subscription is missing its price');
    tier = await paidPlan(current);
  }

  await updateSubscriptionStatus(customerId, subscription.id, status, tier);
}

async function paidPlan(subscription: Stripe.Subscription): Promise<'pro' | 'team' | undefined> {
  const tier = subscriptionTier(subscription);
  if (tier) return tier;

  // Agent checkout uses inline prices, so recovery after an unpaid downgrade
  // needs the plan metadata written when the subscription was created.
  const claimId = subscription.metadata?.claim_id;
  if (subscription.metadata?.source !== 'agent_v1_keys' ||
      subscription.metadata.product !== 'pro' || !claimId) return undefined;
  const items = subscription.items.data;
  if (!items.length) return undefined;
  if (items.length === 1) return 'pro';

  // With multiple items, metadata alone cannot tell us whether the original
  // Pro price is still present. Other products can cost the same amount.
  const claim = await getKeyClaim(claimId);
  if (!claim) return undefined;
  for await (const line of getStripe().checkout.sessions.listLineItems(claim.stripe_session_id)) {
    if (line.price?.id && items.some(item => item.price?.id === line.price?.id)) return 'pro';
  }
  return undefined;
}

async function handleSubscriptionDeleted(subscription: Stripe.Subscription) {
  const customerId = typeof subscription.customer === 'string'
    ? subscription.customer
    : subscription.customer.id;

  await updateSubscriptionStatus(customerId, subscription.id, 'canceled');
}
