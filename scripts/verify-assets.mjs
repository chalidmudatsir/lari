// Memeriksa bahwa setiap URL jsDelivr di katalog benar-benar ada. Jalankan: npm run verify:assets
import { CATALOG } from '../src/assets/catalog.js';
import { access } from 'node:fs/promises';

let failed = 0;
for (const [name, { local, cdn }] of Object.entries(CATALOG)) {
  const disk = await access(new URL(`../public/assets/${local}`, import.meta.url)).then(() => true, () => false);
  if (!cdn) { if (!disk) failed++; console.log(`${disk ? 'OK   ' : 'GAGAL'} ${name.padEnd(12)} lokal=${disk}`); continue; }
  const status = await fetch(cdn, { method: 'HEAD' }).then((r) => r.status, (e) => e.message);
  const ok = disk && status === 200;
  if (!ok) failed++;
  console.log(`${ok ? 'OK   ' : 'GAGAL'} ${name.padEnd(12)} lokal=${disk} cdn=${status}`);
}
if (failed) process.exit(1);
