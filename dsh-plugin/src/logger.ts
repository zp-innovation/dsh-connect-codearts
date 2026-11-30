import { safeErrorMessage } from './store.js';

const logs: string[] = [];
const failures: string[] = [];
const MAX_LOGS = 200;
const MAX_FAILURES = 20;

export function logInfo(...args: unknown[]): void {
  const rendered = args
    .map((x) => (typeof x === 'string' ? x : JSON.stringify(x)))
    .join(' ');
  const line = new Date().toISOString() + ' ' + safeErrorMessage(rendered).slice(0, 600);
  logs.push(line);
  if (logs.length > MAX_LOGS) logs.splice(0, logs.length - MAX_LOGS);
  console.log('[dsh-connect-codearts]', safeErrorMessage(rendered));
}

export function logWarn(...args: unknown[]): void {
  logInfo('WARN', ...args);
}

export function recordFailure(error: unknown): void {
  const clean = safeErrorMessage(error).trim().slice(0, 240);
  if (!clean) return;
  failures.unshift(new Date().toLocaleTimeString() + ' ' + clean);
  if (failures.length > MAX_FAILURES) failures.length = MAX_FAILURES;
  logWarn(clean);
}

export function readLogs(limit = 80): string[] {
  return logs.slice(-Math.max(1, Math.min(MAX_LOGS, limit)));
}

export function readFailures(): string[] {
  return [...failures];
}
