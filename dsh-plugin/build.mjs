import { createRequire } from 'node:module';
import { chmod, mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
let esbuild;
try { esbuild = require('esbuild'); }
catch { esbuild = require('D:/Development/Agent2Plugin/plugins/dsh-billion-context/node_modules/esbuild'); }

const alias = {
  '@deepseek-ai/schemastery': 'C:/Users/Administrator/.dsh/profiles/desktop/node_modules/@deepseek-ai/schemastery/lib/index.mjs',
};

const serverExternals = [
  '@deepseek-ai/cordis',
  '@deepseek-ai/dsh-atomic-write',
  '@deepseek-ai/dsh-home-paths',
  '@deepseek-ai/dsh-host-webserver',
  '@deepseek-ai/dsh-llm',
  '@deepseek-ai/dsh-llm-pi-ai',
  '@deepseek-ai/dsh-settings',
  '@earendil-works/pi-ai',
  '@earendil-works/pi-ai/api/openai-completions.lazy',
  '@earendil-works/pi-ai/*',
  'undici',
];

await mkdir(resolve(here, 'lib'), { recursive: true });
await esbuild.build({
  entryPoints: [resolve(here, 'src/index.ts')],
  outfile: resolve(here, 'lib/index.js'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  sourcemap: false,
  alias,
  external: serverExternals,
});

const dts = [
  'export const name: string;',
  'export const inject: string[];',
  'export const Config: unknown;',
  'export function apply(ctx: unknown, config?: unknown): Promise<unknown>;',
].join('\n');
await writeFile(resolve(here, 'lib/index.d.ts'), dts);

await esbuild.build({
  entryPoints: [resolve(here, 'src/bin.ts')],
  outfile: resolve(here, 'lib/bin.js'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  sourcemap: false,
});
await chmod(resolve(here, 'lib/bin.js'), 0o755);

// 守护进程独立入口：spawnKeeper 以 ELECTRON_RUN_AS_NODE=1 拉起 lib/keeper-main.js，
// 因此它必须完整自包含（内联 store/oauth/signing，不 external 宿主包）。
await esbuild.build({
  entryPoints: [resolve(here, 'src/keeper-main.ts')],
  outfile: resolve(here, 'lib/keeper-main.js'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  sourcemap: false,
});

const client = await esbuild.build({
  entryPoints: [resolve(here, 'src/client/index.tsx')],
  bundle: true,
  write: false,
  platform: 'browser',
  format: 'cjs',
  target: 'es2022',
  jsx: 'automatic',
  external: ['react', 'react/jsx-runtime', 'react-dom'],
});
const source = client.outputFiles[0].text;
const wrapperHead = 'window.__ModuleLoader__.load({ id: "dsh-connect-codearts", factory: (require) => { var module = { exports: {} }; var exports = module.exports;';
const wrapperTail = 'return module.exports; } });';
const wrapped = wrapperHead + '\n' + source + '\n' + wrapperTail + '\n';
await writeFile(resolve(here, 'lib/client.js'), wrapped);
await chmod(resolve(here, 'lib/client.js'), 0o644);
console.log('built dsh-connect-codearts server and client');
