/**
 * GET /v1/keys/claims/:id
 *
 * unpaid      → 402  { pay_url, claim_url }
 * processing  → 202  (paid; webhook has not issued yet)
 * issued      → 200  { api_key } exactly once
 * claimed     → 409
 * expired     → 410
 */

import type { VercelRequest, VercelResponse } from '@vercel/node';
import { consumeKeyClaim, getKeyClaim, initDb } from '../../../lib/db.js';
import {
  claimUrl,
  paymentRequiredBody,
  publicBaseUrl,
  setCors,
} from '../../../lib/http.js';
import { canOfferProCheckout } from '../../../lib/pro-checkout.js';
import { getStripe } from '../../../lib/stripe-client.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(res, 'GET, OPTIONS');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Browser fetch/XHR uses "empty". Embedded resources cannot use the JSON
  // response and would spend the agent's one-time claim just by loading.
  const destination = req.headers['sec-fetch-dest'];
  const navigation = req.headers['sec-fetch-mode'] === 'navigate' || destination === 'document';
  if (destination && destination !== 'empty' && !navigation) {
    return res.status(204).end();
  }

  // A speculative GET must leave the one-time key for the agent.
  const purposes = [
    req.headers['sec-purpose'], req.headers.purpose,
    req.headers['x-purpose'], req.headers['x-moz'],
  ];
  // Chat link previews can omit Purpose and send the same Accept header as an agent.
  const chatPreview = /^WhatsApp\/|\b(?:Slackbot-LinkExpanding|SkypeUriPreview|Twitterbot|Discordbot|TelegramBot|facebookexternalhit)\b/i.test(
    req.headers['user-agent'] ?? '',
  );
  if (chatPreview || purposes.some(value => /\b(?:prefetch|preview)\b/i.test(String(value)))) {
    return res.status(204).end();
  }

  const claimId = String(req.query.id ?? '').trim();
  if (!isUuid(claimId)) {
    return res.status(404).json({ error: 'claim_not_found' });
  }

  const base = publicBaseUrl(req);
  function storeUnavailable() {
    res.setHeader('Retry-After', '5');
    return res.status(503).json({
      error: 'claim_store_unavailable',
      claim_url: claimUrl(base, claimId),
    });
  }

  let claim;
  try {
    await initDb();
    claim = await getKeyClaim(claimId);
  } catch {
    return storeUnavailable();
  }

  if (!claim) {
    return res.status(404).json({ error: 'claim_not_found' });
  }

  // Claims can outlive a deployment that used Stripe test mode.
  if (process.env.VERCEL_ENV === 'production' && claim.stripe_session_id.startsWith('cs_test_')) {
    return res.status(503).json({ error: 'Live checkout unavailable' });
  }

  const self = claimUrl(base, claim.id);
  const expired = new Date(claim.expires_at).getTime() < Date.now();

  // Delayed payments can settle after the initial deadline. The signed webhook
  // starts a fresh delivery window on issuance, which must still be enforced.
  if (expired && claim.status === 'issued') {
    return res.status(410).json({ error: 'claim_expired' });
  }

  if (claim.status === 'expired') {
    return res.status(410).json({ error: 'claim_expired' });
  }

  const mode = req.headers['sec-fetch-mode'];
  // Some webviews omit Fetch Metadata. Keep JSON and wildcard polling intact.
  const accept = req.headers.accept ?? '';
  const acceptedTypes = accept.split(',').flatMap(range => {
    const [type, ...parameters] = range.split(';');
    if (parameters.some(value => /^\s*q\s*=\s*0(?:\.0*)?\s*$/i.test(value))) return [];
    return [type.trim().toLowerCase()];
  });
  // A webview may list XHTML first. An explicit q=0 excludes a format.
  const htmlRequest = !mode && acceptedTypes.includes('text/html')
    && (acceptedTypes[0] === 'text/html' || acceptedTypes[0] === 'application/xhtml+xml')
    && !acceptedTypes.includes('application/json');
  const browserVisit = navigation || htmlRequest;

  function redirectBuyer(location: string) {
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Location', location);
    return res.status(303).end();
  }

  if (claim.status === 'claimed') {
    if (claim.claimed_at === null) {
      // Returning buyers sign in with the emailed key. No agent poll can retrieve it.
      if (browserVisit) return redirectBuyer('/pricing#claim');
      return res.status(409).json({
        error: 'email_only',
        message: 'Check the checkout inbox for your account key.',
      });
    }
    return res.status(409).json({ error: 'already_claimed' });
  }

  function processingResponse() {
    if (browserVisit) return redirectBuyer('/agent-checkout-return');
    return res.status(202).json({
      status: 'processing',
      claim_url: self,
    });
  }

  if (claim.status === 'issued') {
    // Opening the link in a tab must not spend the agent's one-time claim.
    if (browserVisit) return redirectBuyer('/agent-checkout-return');

    let apiKey;
    try {
      apiKey = await consumeKeyClaim(claim.id);
    } catch {
      // The write may have committed. Recheck the same claim on the next poll.
      return storeUnavailable();
    }
    if (!apiKey) {
      return res.status(409).json({ error: 'already_claimed' });
    }
    return res.status(200).json({
      api_key: apiKey,
      claimed: true,
    });
  }

  if (claim.status === 'processing') return processingResponse();

  // Stripe can expire Checkout before the local claim deadline.
  const session = await retrieveCheckout(claim.stripe_session_id);
  // The webhook may still be in flight. A lookup failure cannot confirm nonpayment.
  if (!session) {
    res.setHeader('Retry-After', '5');
    return res.status(503).json({
      error: 'checkout_status_unavailable',
      claim_url: self,
    });
  }
  // A completed Checkout can still be settling after the original 24 hours.
  // The signed failure event explicitly expires those claims.
  const pending = session.payment_status === 'paid' || session.status === 'complete';
  if (session.status === 'expired' || (expired && !pending)) {
    return res.status(410).json({ error: 'claim_expired' });
  }

  if (pending) return processingResponse();

  if (!canOfferProCheckout()) {
    return res.status(503).json({ error: 'Checkout is not configured', claim_url: self });
  }

  // Resume only the hosted checkout Stripe currently offers for this claim.
  if (process.env.VERCEL_ENV === 'production' && (!session.livemode || !session.url)) {
    res.setHeader('Retry-After', '5');
    return res.status(503).json({ error: 'Live checkout unavailable', claim_url: self });
  }

  // A buyer may open the claim instead of the payment link. Keep the claim
  // URL out of the Referer and leave JSON polling to the agent.
  if (browserVisit && session.status === 'open' && session.url?.startsWith('https://checkout.stripe.com/')) {
    return redirectBuyer(session.url);
  }

  return res.status(402).json(
    paymentRequiredBody({
      pay_url: session.url || claim.stripe_session_url,
      claim_url: self,
    }),
  );
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

async function retrieveCheckout(sessionId: string) {
  try {
    return await getStripe().checkout.sessions.retrieve(sessionId);
  } catch {
    return null;
  }
}
