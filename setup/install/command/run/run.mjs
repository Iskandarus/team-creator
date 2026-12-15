// The run of a kit's own installer within a limit: its lines handed on as they come, and the installer stopped with every process it started once the limit passes.

import { spawnProgram } from '../program.mjs';
import { lineStream } from './lines.mjs';
import { stopTree } from './tree.mjs';

/** The limit of the run in seconds when the owner names none. */
export const INSTALLER_LIMIT = 600;

/** The longest wait setTimeout takes; a longer limit waits as long, which no installer outlasts. */
const LONGEST_TIMER_MS = 2 ** 31 - 1;
const CLOSE_AFTER_STOP_MS = 1000;
const FORWARDED = ['SIGINT', 'SIGTERM', 'SIGHUP'];

/** Hands each chunk of `source` to `lines`, pausing it while the setup's own `target` stream waits to drain, so no output piles up in memory. */
function pipeLines(source, lines, target) {
  source.setEncoding('utf8');
  source.on('data', (chunk) => {
    lines.push(chunk);
    if (!target.writableNeedDrain) return;
    source.pause();
    target.once('drain', () => source.resume());
  });
  source.on('end', () => lines.end());
}

/** Sends a signal the setup gets on to the process group `pid` leads, which a terminal's Ctrl+C does not reach, then ends the setup by it as before; answers the call that stops forwarding. */
function forwardSignals(pid) {
  if (process.platform === 'win32' || pid === undefined) return () => {};
  const handlers = FORWARDED.map((signal) => [
    signal,
    () => {
      try {
        process.kill(-pid, signal);
      } catch {}
      unforward();
      process.kill(process.pid, signal);
    },
  ]);
  const unforward = () => handlers.forEach(([signal, handler]) => process.removeListener(signal, handler));
  handlers.forEach(([signal, handler]) => process.on(signal, handler));
  return unforward;
}

/** The end of `child`: its status and signal once it and its pipes closed, or an `error` when it did not start. */
const endOf = (child) =>
  new Promise((done) => {
    let error;
    child.on('error', (failed) => {
      error = failed;
      if (child.pid === undefined) done({ status: null, signal: null, error });
    });
    child.on('close', (status, signal) => done({ status, signal, error }));
  });

/** Stops `child` with every process it started, then closes its pipes a second after if a process outside the stop still holds them; answers whether the stop confirmed they all ended, once `ended` came. */
async function stopAndClose(child, ended) {
  let confirmed = false;
  try {
    confirmed = await stopTree(child.pid, child.exitCode !== null || child.signalCode !== null);
  } catch {}
  const late = setTimeout(() => [child.stdout, child.stderr].forEach((stream) => stream.destroy()), CLOSE_AFTER_STOP_MS);
  await ended;
  clearTimeout(late);
  return confirmed;
}

/** Runs `program` with `args` in `root` for at most `seconds`, its stdout lines to `out` and its stderr lines to `err` as they come; answers its `status` or `signal`, an `error` when it could not start, whether it was `stopped` at the limit and whether the stop confirmed its tree `ended`, and its `last` stderr line. */
export async function runWithin(program, args, root, { seconds = INSTALLER_LIMIT, out, err }) {
  const errLines = lineStream(err);
  let child;
  try {
    child = spawnProgram(program, args, root);
  } catch (error) {
    return { status: null, signal: null, error, stopped: false, ended: true, last: errLines.last() };
  }
  pipeLines(child.stdout, lineStream(out), process.stdout);
  pipeLines(child.stderr, errLines, process.stderr);
  const unforward = forwardSignals(child.pid);
  const ended = endOf(child);
  let stopping = null;
  const timer = setTimeout(() => {
    stopping = stopAndClose(child, ended);
  }, Math.min(seconds * 1000, LONGEST_TIMER_MS));
  try {
    const end = await ended;
    const treeEnded = stopping === null || (await stopping);
    return { ...end, stopped: stopping !== null, ended: treeEnded, last: errLines.last() };
  } finally {
    clearTimeout(timer);
    unforward();
  }
}
