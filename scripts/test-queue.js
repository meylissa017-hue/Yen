#!/usr/bin/env node
const { runWithConcurrency } = require('../server/src/services/mailer');

(async () => {
  const n = 50;
  const items = Array.from({ length: n }, (_, i) => i);
  let maxActive = 0;
  let active = 0;
  const started = Date.now();

  const { done, failed } = await runWithConcurrency(
    items,
    async () => {
      active++;
      maxActive = Math.max(maxActive, active);
      await new Promise((r) => setTimeout(r, 30));
      active--;
      return true;
    },
    { concurrency: 10 }
  );

  const ms = Date.now() - started;
  if (done !== n || failed !== 0) throw new Error('Keputusan queue salah');
  if (maxActive > 10) throw new Error(`Concurrency pecah: ${maxActive}`);
  console.log(`OK queue: ${n} item, maxActive=${maxActive}, ${ms}ms`);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
