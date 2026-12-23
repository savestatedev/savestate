import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

import { expect, it } from 'vitest';

import { HUMAN_PRO_PAYMENT_LINK, HUMAN_TEAM_PAYMENT_LINK } from '../../api/lib/pro-checkout.js';

const html = readFileSync('site/pricing.html', 'utf8');

function calculator() {
  const fields = new Map<string, ReturnType<typeof field>>();
  function field(value = '') {
    return {
      value, files: [], validity: { valid: true }, textContent: '',
      get valueAsNumber() { return Number(this.value); },
      input: () => {},
      addEventListener(_: string, listener: () => void) { this.input = listener; },
    };
  }
  for (const [, id, value] of html.matchAll(/<input id="([^"]+)"[^>]*? value="([^"]+)"/g)) {
    fields.set('#' + id, field(value));
  }
  const output = {
    message: '', href: '',
    get textContent() { return this.message; },
    set textContent(value: string) {
      this.message = value;
      this.href = '';
    },
    replaceChildren(_: string, link: { href: string }, details: string) {
      this.href = link.href;
      this.message = details;
    },
  };
  const capacity = {
    ...field(),
    querySelector(selector: string) {
      if (selector === 'output') return output;
      if (!fields.has(selector)) fields.set(selector, field());
      return fields.get(selector)!;
    },
  };
  fields.set('#period', field('day'));
  const document = {
    getElementById: () => capacity,
    createElement: () => ({}),
    querySelector(selector: string) {
      const attr = selector.slice(1, -1);
      return { href: html.match(new RegExp('<a href="([^"]+)"[^>]*' + attr))?.[1] };
    },
  };
  runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)![1], { document });
  function enter(id: string, value: string) {
    const input = fields.get('#' + id)!;
    input.value = value;
    input.input();
    capacity.input();
  }
  return { enter, output };
}

it('estimates twelve monthly exports and links to the plan that fits', () => {
  const { enter, output } = calculator();
  enter('period', 'month');
  expect(output.textContent).toContain('24 MiB');
  expect(output.href).toBe(HUMAN_PRO_PAYMENT_LINK);
  enter('size', '1024');
  expect(output.textContent).toContain('10 months');
  expect(output.href).toBe(HUMAN_TEAM_PAYMENT_LINK);
});

it('preserves a custom history length and checks weekly storage limits', () => {
  const { enter, output } = calculator();
  enter('count', '5');
  enter('period', 'week');
  enter('frequency', '2');
  enter('size', '1024');
  expect(output.href).toBe(HUMAN_PRO_PAYMENT_LINK);
  expect(output.textContent).toContain('5 weeks');
  enter('size', '5120');
  expect(output.href).toBe(HUMAN_TEAM_PAYMENT_LINK);
  expect(output.textContent).toContain('51,200 MiB of 51,200 MiB');
  enter('size', '5120.01');
  expect(output.textContent).toContain('exceeds the Team limit');
});

it('reserves space for existing archives before recommending a checkout', () => {
  const { enter, output } = calculator();
  enter('period', 'month');
  enter('size', '100');
  enter('existing', '9040');
  expect(output.href).toBe(HUMAN_PRO_PAYMENT_LINK);
  expect(output.textContent).toContain('10,240 MiB of 10,240 MiB');
  expect(output.textContent).toContain('Pro holds up to 12 months');

  enter('existing', '9040.01');
  expect(output.href).toBe(HUMAN_TEAM_PAYMENT_LINK);
  expect(output.textContent).toContain('Pro holds up to 11 months');
  enter('existing', '50000');
  expect(output.textContent).toContain('Pro cannot fit the existing archives');
  expect(output.textContent).toContain('Team holds up to 12 months');
  enter('existing', '50000.01');
  expect(output.textContent).toContain('exceeds the Team limit');
  expect(output.href).toBe('');
  enter('existing', '0');
  expect(output.href).toBe(HUMAN_PRO_PAYMENT_LINK);
  expect(output.textContent).toContain('1,200 MiB of 10,240 MiB');
});
