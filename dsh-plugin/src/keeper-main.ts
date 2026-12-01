import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { KEEPER_INTERVAL_MS } from './constants.js';
import { keeperLogPath, keeperStatePath } from './keeper.js';
import { atomicWrite, CodeArtsCredentialStore, safeErrorMessage } from './store.js';

function appendLog(line) {
  try {
    const file = keeperLogPath();
    mkdirSync(dirname(file), { recursive: true });
    appendFileSync(file, new Date().toISOString() + ' ' + line + '\n', 'utf8');
  } catch {}
}

async function runOnce(store) {
  const beat = { pid: process.pid, lastBeatAt: Date.now(), lastError: undefined };
  try {
    const res = await store.reviveAndMaintainAll({ skipStsRefresh: false });
    const refreshed = res.filter(r => r.ok && r.action === 'refreshed').length;
    const failed = res.filter(r => !r.ok);
    if (refreshed > 0 || failed.length > 0) {
      appendLog('sweep refreshed=' + refreshed + ' failed=' + failed.length + (failed[0]?.error ? ' err=' + failed[0].error : ''));
    }
    if (failed.length > 0 && refreshed === 0) beat.lastError = failed[0].error;
  } catch (err) {
    const msg = safeErrorMessage(err);
    beat.lastError = msg;
    appendLog('sweep error: ' + msg);
  }
  try {
    atomicWrite(keeperStatePath(), beat);
  } catch {}
}

const store = new CodeArtsCredentialStore();
appendLog('keeper started pid=' + process.pid);
await runOnce(store);

const timer = setInterval(() => {
  void runOnce(store);
}, KEEPER_INTERVAL_MS);

process.on('SIGTERM', () => {
  clearInterval(timer);
  appendLog('keeper stopped');
  process.exit(0);
});
