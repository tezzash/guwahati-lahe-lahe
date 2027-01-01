#!/usr/bin/env node
/**
 * Automated QA & bundle-budget verification for Guwahati: Lahe Lahe.
 * Runs: typecheck (tsc --noEmit), production build, road geometry check,
 * and reports dist/ JS/CSS/HDR asset sizes.
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

function run(label, cmd) {
  console.log(`\n=== ${label} ===`);
  execSync(cmd, { cwd: ROOT, stdio: 'inherit' });
}

run('TypeScript Check', 'npx tsc --noEmit');
run('Vite Production Build', 'npx vite build');
run('OSM Road Network Validator', 'npm run check:roads');

console.log('\n=== Bundle Size Report ===');
const assetsDir = path.join(ROOT, 'dist', 'assets');
let totalJs = 0;
let totalCss = 0;
let maxJs = { name: '', bytes: 0 };

if (fs.existsSync(assetsDir)) {
  const entries = fs
    .readdirSync(assetsDir, { withFileTypes: true })
    .filter((d) => d.isFile())
    .map((d) => {
      const full = path.join(assetsDir, d.name);
      return { name: d.name, bytes: fs.statSync(full).size };
    })
    .sort((a, b) => b.bytes - a.bytes);

  for (const f of entries) {
    const kb = (f.bytes / 1024).toFixed(1);
    if (f.name.endsWith('.js')) {
      totalJs += f.bytes;
      if (f.bytes > maxJs.bytes) maxJs = f;
    } else if (f.name.endsWith('.css')) {
      totalCss += f.bytes;
    }
    console.log(`  ${kb.padStart(8)} kB  ${f.name}`);
  }
}

console.log(
  `\nTotals: JS ${(totalJs / 1024).toFixed(1)} kB · CSS ${(totalCss / 1024).toFixed(1)} kB · Largest chunk: ${maxJs.name} (${(maxJs.bytes / 1024).toFixed(1)} kB)`,
);
if (maxJs.bytes > 1024 * 1024) {
  console.warn(`WARN: Largest JS chunk exceeds 1024 kB budget (${(maxJs.bytes / 1024).toFixed(1)} kB)`);
} else {
  console.log('Bundle budget check: OK (all chunks <= 1024 kB)');
}
