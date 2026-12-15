// The stop of a program and every process it started, and the wait until they have ended: its process group elsewhere than Windows, and on Windows the tree of parent ids taskkill walks, each pid of it read from what taskkill says; a program that ended on Windows leads no such tree, so its stop there is never confirmed.

import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';

const onWindows = process.platform === 'win32';
const onLinux = process.platform === 'linux';
/** The longest wait for the stopped processes to end. */
export const STOP_WAIT_SECONDS = 10;
const LONGEST_WAIT_MS = STOP_WAIT_SECONDS * 1000;
const POLL_MS = 25;

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** The state letter and the process group of the process `pid` from /proc, or null when it has none. */
function procStat(pid) {
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, 'utf8');
    const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
    return { state: fields[0], group: Number(fields[2]) };
  } catch {
    return null;
  }
}

/** Whether `id` answers a signal 0: a process, or with a minus a process group with a member. */
function answers(id) {
  try {
    process.kill(id, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

/** Whether the process `pid` has not ended; a zombie on Linux has. */
function isRunning(pid) {
  if (!answers(pid)) return false;
  return !onLinux || procStat(pid)?.state !== 'Z';
}

/** Whether a process of the group `group` has not ended, read from /proc on Linux, where a zombie no one reaps keeps a group answering. */
function groupRunning(group) {
  if (!onLinux) return answers(-group);
  return readdirSync('/proc').filter((name) => /^\d+$/.test(name)).map(procStat).some((stat) => stat?.group === group && stat.state !== 'Z');
}

async function waitUntil(ended) {
  for (const until = Date.now() + LONGEST_WAIT_MS; Date.now() < until; await pause(POLL_MS)) {
    if (ended()) return true;
  }
  return ended();
}

/** Ends the program `pid` and every process it started, at once and with no chance to linger, and waits until they have ended, on Windows each pid taskkill names but the setup's own, the parent of `pid`; answers whether they did within the wait, never on Windows when the program had `ended` before the stop, since what it started is out of reach there. */
export async function stopTree(pid, ended = false) {
  if (!onWindows) {
    try {
      process.kill(-pid, 'SIGKILL');
    } catch {}
    return waitUntil(() => !groupRunning(pid));
  }
  if (ended) return false;
  const killed = spawnSync('taskkill', ['/T', '/F', '/PID', String(pid)], { encoding: 'latin1', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const tree = new Set([pid, ...(`${killed.stdout}${killed.stderr}`.match(/\d+/g) ?? []).map(Number)]);
  tree.delete(process.pid);
  return waitUntil(() => [...tree].every((member) => !isRunning(member)));
}
