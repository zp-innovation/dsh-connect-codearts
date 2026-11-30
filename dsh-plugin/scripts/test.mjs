import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const base = resolve(here, '..');
const required = [
  'package.json', 'cordis.patch.yml', 'build.mjs', 'README.md',
  'locale/settings.codearts.json', 'src/index.ts', 'src/client/index.tsx',
];
for (const file of required) assert.ok(existsSync(resolve(base, file)), 'missing ' + file);

const pkg = JSON.parse(readFileSync(resolve(base, 'package.json'), 'utf8'));
assert.equal(pkg.name, 'dsh-connect-codearts');
assert.equal(pkg.license, 'AGPL-3.0-only');
assert.equal(pkg.main, 'lib/index.js');
assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml');
assert.equal(pkg.dsh.client.platform, 'web');
assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-slots'));

const patch = readFileSync(resolve(base, 'cordis.patch.yml'), 'utf8');
assert.match(patch, /id: dsh-connect-codearts/);
assert.match(patch, /name: dsh-connect-codearts/);

const src = readFileSync(resolve(base, 'src/index.ts'), 'utf8');
assert.match(src, /registerAdapter\(\[PROVIDER\], adapter\)/);
assert.match(src, /registerConfigurableProviders/);
assert.match(src, /registerModelDiscovery/);
assert.match(src, /shimToken: z\.string/);
assert.match(src, /clockNow: \(\) => Date\.now\(\)/);

const signer = readFileSync(resolve(base, 'src/signing.ts'), 'utf8');
assert.match(signer, /SIGNING_ALGORITHM/);
assert.match(signer, /canonicalUriOf/);
assert.match(signer, /canonicalQueryOf/);
assert.match(signer, /force trailing slash|endsWith\('\/'\)/);

const upstream = readFileSync(resolve(base, 'src/upstream.ts'), 'utf8');
assert.match(upstream, /useragents/);
assert.match(upstream, /\/v1\/model\/builtin/);
assert.match(upstream, /benefit-gateway-config/);
assert.match(upstream, /package_credit_expiring_amount/);
assert.match(upstream, /WELFARE_LEDGER_VERSION/);

const adapter = readFileSync(resolve(base, 'src/adapter.ts'), 'utf8');
assert.match(adapter, /User-Session-Id/);
assert.match(adapter, /\[DONE\]/);
assert.match(adapter, /MAX_REQUEST_BYTES/);
assert.match(adapter, /hostIsLoopback/);
assert.match(adapter, /originIsLoopback/);

console.log('dsh-connect-codearts static checks passed');
