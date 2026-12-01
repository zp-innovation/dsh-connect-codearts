import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pidAlive } from './refresh-lock.js';
import { atomicWrite, readJson, stateDir } from './store.js';

export function keeperStatePath() {
  return join(stateDir(), 'keeper.json');
}

export function keeperLogPath() {
  return join(stateDir(), 'keeper.log');
}

export function keeperScriptPath() {
  const here = dirname(fileURLToPath(import.meta.url));
  return join(here, 'keeper-main.js');
}

export function readKeeperStatus(enabled) {
  const state = readJson(keeperStatePath(), null);
  const pid = Number(state?.pid) || 0;
  const alive = pid > 0 && pidAlive(pid);
  return {
    enabled: Boolean(enabled),
    alive,
    ...(alive ? { pid } : {}),
    ...(typeof state?.lastBeatAt === 'number' ? { lastBeatAt: state.lastBeatAt } : {}),
    logPath: keeperLogPath(),
    ...(state?.lastError ? { error: String(state.lastError) } : {}),
  };
}

export function spawnKeeper() {
  const script = keeperScriptPath();
  if (!existsSync(script)) {
    return { ok: false, reason: '未找到 lib/keeper-main.js，请重新构建插件' };
  }
  const existing = readKeeperStatus(true);
  if (existing.alive) {
    return { ok: true, pid: existing.pid };
  }
  try {
    mkdirSync(dirname(keeperStatePath()), { recursive: true });
    const env = {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      DSH_CODEARTS_KEEPER_CHILD: '1',
    };
    const child = spawn(process.execPath, [script], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
      env,
    });
    child.unref();
    if (child.pid) {
      atomicWrite(keeperStatePath(), { pid: child.pid, startedAt: Date.now(), lastBeatAt: Date.now() });
      return { ok: true, pid: child.pid };
    }
    return { ok: false, reason: '未能获取守护进程 PID' };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

export function stopKeeper() {
  const state = readJson(keeperStatePath(), null);
  const pid = Number(state?.pid) || 0;
  if (pid > 0 && pidAlive(pid)) {
    try { process.kill(pid, 'SIGTERM'); } catch {}
  }
  try { unlinkSync(keeperStatePath()); } catch {}
  return { stopped: true, pid: pid || undefined };
}
