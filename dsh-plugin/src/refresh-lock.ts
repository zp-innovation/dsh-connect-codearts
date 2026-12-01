import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { closeSync, mkdirSync, openSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { REFRESH_LOCK_STALE_MS } from './constants.js';

export function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  if (pid === process.pid) return true;
  if (process.platform === 'win32') {
    try {
      const out = execFileSync('tasklist', ['/FI', 'PID eq ' + pid, '/NH', '/FO', 'CSV'], {
        encoding: 'utf8',
        windowsHide: true,
        timeout: 3000,
      });
      return out.includes('"' + pid + '"') || new RegExp('\\b' + pid + '\\b').test(out);
    } catch {
      return true;
    }
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === 'EPERM';
  }
}

function lockPathOf(baseDir, accountId) {
  const hash = createHash('sha256').update(String(accountId || 'default')).digest('hex').slice(0, 12);
  return join(baseDir, 'refresh-' + hash + '.lock');
}

function readLockHolder(file) {
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'));
    if (parsed && typeof parsed === 'object') {
      return { pid: Number(parsed.pid) || 0, at: Number(parsed.at) || 0 };
    }
  } catch {}
  try {
    const st = statSync(file);
    return { pid: 0, at: st.mtimeMs || 0 };
  } catch {
    return null;
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export async function withRefreshLock(baseDir, accountId, fn, options = {}) {
  const file = lockPathOf(baseDir, accountId);
  const waitMs = options.waitMs ?? 15000;
  const staleMs = options.staleMs ?? REFRESH_LOCK_STALE_MS;
  const deadline = Date.now() + waitMs;
  mkdirSync(dirname(file), { recursive: true });

  let acquired = false;
  let waited = false;

  while (Date.now() < deadline) {
    try {
      const fd = openSync(file, 'wx', 0o600);
      try {
        writeFileSync(fd, JSON.stringify({ pid: process.pid, at: Date.now() }), 'utf8');
      } finally {
        closeSync(fd);
      }
      acquired = true;
      break;
    } catch (err) {
      if (err?.code !== 'EEXIST') throw err;
      const holder = readLockHolder(file);
      const isStale = !holder
        || (holder.at > 0 && Date.now() - holder.at > staleMs)
        || (holder.pid > 0 && !pidAlive(holder.pid));
      if (isStale) {
        try { unlinkSync(file); } catch {}
        continue;
      }
      waited = true;
      await sleep(120 + Math.floor(Math.random() * 180));
    }
  }

  try {
    return await fn({ acquired, waited });
  } finally {
    if (acquired) {
      try { unlinkSync(file); } catch {}
    }
  }
}
