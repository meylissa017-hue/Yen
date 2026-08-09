#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const count = Number(process.argv[2] || 500);
const out = path.join(__dirname, '..', 'samples', `penerima-${count}.csv`);
fs.mkdirSync(path.dirname(out), { recursive: true });

const lines = ['nama,email'];
for (let i = 1; i <= count; i++) {
  const n = String(i).padStart(3, '0');
  lines.push(`Peserta ${n},peserta${n}@contoh.test`);
}
fs.writeFileSync(out, lines.join('\n') + '\n', 'utf8');
console.log(`CSV demo ditulis: ${out} (${count} penerima)`);
