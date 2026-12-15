// The setup run on the long modes of the stand-in installer: the pid file and the release file outside the project, the setup's pipes read as they come, and the end of every pid a run noted.

import { commandSetup } from '../support.mjs';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tempFolder } from '../../../support.mjs';
import { lines } from '../../support.mjs';

export const GO = ['--run-installer'];
export const REMOVED = '; the branch creator/setup-kit was removed, and a second run installs the kit again';

const SETUP = fileURLToPath(new URL('../../../../setup/setup.mjs', import.meta.url));

export const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** The stand-in setup with the installer in `mode`, `extra` beside it; `pids()` answers what the installer and its grandchild noted, `release()` lets a waiting installer go on. */
export function longSetup(mode, extra = {}) {
  const folder = tempFolder('long-installer-');
  const pidFile = join(folder, 'pids.log');
  const releaseFile = join(folder, 'release');
  const fake = commandSetup({ KIT_INSTALL_MODE: mode, KIT_INSTALL_PIDS: pidFile, KIT_INSTALL_RELEASE: releaseFile, ...extra });
  const pids = () => (existsSync(pidFile) ? readFileSync(pidFile, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line)) : []);
  return { ...fake, pids, release: () => writeFileSync(releaseFile, 'go\n') };
}

/** Every pid of the entries `noted`. */
export const notedPids = (noted) => noted.flatMap((entry) => Object.values(entry));

/** Whether the process `pid` still runs: it answers a signal 0 and, on Linux, is no zombie. */
export function isRunning(pid) {
  try {
    process.kill(pid, 0);
  } catch (error) {
    return error.code === 'EPERM';
  }
  if (process.platform !== 'linux') return true;
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, 'utf8');
    return stat.slice(stat.lastIndexOf(')') + 2)[0] !== 'Z';
  } catch {
    return false;
  }
}

/** Ends each of `pids` that still runs. */
export function endAll(pids) {
  for (const pid of pids.filter(isRunning)) {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {}
  }
}

/** The setup started on `repo` with `args`, its pipes read as they come: `seen(name, line)` waits up to `ms` for a whole line on `stdout` or `stderr`, `done` gives the status, the output and the time it ran. */
export function startSetup(repo, env, args) {
  const started = Date.now();
  const child = spawn(process.execPath, [SETUP, '--target', repo, ...args], { cwd: repo, env, windowsHide: true });
  const out = { stdout: '', stderr: '' };
  for (const name of ['stdout', 'stderr']) {
    child[name].setEncoding('utf8');
    child[name].on('data', (chunk) => {
      out[name] += chunk;
    });
  }
  const done = new Promise((resolve) => child.on('close', (status) => resolve({ status, ...out, ms: Date.now() - started })));
  const whole = (text) => lines(text.slice(0, text.lastIndexOf('\n') + 1));
  const seen = async (name, line, ms) => {
    for (const until = Date.now() + ms; Date.now() < until; await pause(20)) {
      if (whole(out[name]).includes(line)) return true;
    }
    return false;
  };
  return { child, done, seen, out };
}
