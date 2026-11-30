import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const base = resolve(here, '..');
const files = [];
const walk = dir => {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'lib' || name === 'dist') continue;
    const file = join(dir, name);
    if (statSync(file).isDirectory()) walk(file);
    else if (/\.(tsx?|css|js|mjs)$/.test(name)) files.push(file);
  }
};
walk(base);
const classNamePattern = /className=(?:\{String\.raw`([^`]*)`\}|"([^"]+)")/g;
const cssClassPattern = /\.(-?[_a-zA-Z]+[\w-]*)/g;
const allowed = cls => /^dsm-codearts(-|$)/.test(cls);
const violations = [];
for (const file of files) {
  const text = readFileSync(file, 'utf8');
  const classes = [];
  for (const match of text.matchAll(classNamePattern)) {
    const value = match[1] ?? match[2] ?? '';
    for (const cls of value.split(/\s+/)) if (cls) classes.push(cls);
  }
  if (file.endsWith('.css')) for (const match of text.matchAll(cssClassPattern)) classes.push(match[1]);
  for (const cls of classes) if (!allowed(cls)) violations.push(file.replace(base + '/', '') + ': ' + cls);
}
if (violations.length) {
  console.error('Non-namespaced classes found:\n' + violations.join('\n'));
  process.exit(1);
}
console.log('namespace check passed (' + files.length + ' files)');
