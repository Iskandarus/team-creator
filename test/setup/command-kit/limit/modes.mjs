// The long modes of the stand-in installer, each noting its pids in KIT_INSTALL_PIDS and ending by itself after 300 s: `stream` prints a line in two pieces and a warning, then waits for KIT_INSTALL_RELEASE; `hang` starts a grandchild, says what it waits for and hangs, or for a `holder` grandchild exits while that one holds its output; `flood` writes 65 MiB to each pipe, then exits with KIT_INSTALL_CODE when it names one.

import { spawn } from 'node:child_process';
import { appendFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const LIFETIME_MS = 300000;
const FLOOD_MIB = 65;

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const note = (entry) => appendFileSync(process.env.KIT_INSTALL_PIDS, `${JSON.stringify(entry)}\n`);

/** Writes `text` to `stream` and waits until it is handed on. */
const write = (stream, text) => new Promise((resolve) => stream.write(text, resolve));

async function stream() {
  process.stdout.write('kit-install: step ');
  await pause(300);
  process.stdout.write('one\n');
  process.stderr.write('kit-install: warning one\n');
  const until = Date.now() + LIFETIME_MS;
  while (!existsSync(process.env.KIT_INSTALL_RELEASE)) {
    if (Date.now() > until) process.exit(9);
    await pause(50);
  }
}

/** The options of the grandchild `kind` names: a `holder` outlives the installer, detached, with its stdout and stderr. */
const grandchildOptions = (kind) => (kind === 'holder' ? { stdio: ['ignore', 'inherit', 'inherit'], detached: true, windowsHide: true } : { stdio: 'ignore', windowsHide: true });

/** Starts the grandchild as KIT_INSTALL_GRANDCHILD asks: through the shell for `shell`, else as a plain child, which ignores SIGTERM for `stubborn`. */
function startGrandchild(kind) {
  const script = join(import.meta.dirname, 'grandchild.mjs');
  const options = grandchildOptions(kind);
  const child = kind === 'shell' ? spawn(`"${process.execPath}" "${script}"`, { ...options, shell: true }) : spawn(process.execPath, [script], options);
  note({ grandchild: child.pid });
}

async function hang() {
  const kind = process.env.KIT_INSTALL_GRANDCHILD;
  startGrandchild(kind);
  await write(process.stderr, 'kit-install: waiting for the registry\n');
  if (kind === 'holder') process.exit(0);
  await pause(LIFETIME_MS);
  process.exit(9);
}

async function flood() {
  const block = `${'kit-install: flood '.padEnd(1023, '.')}\n`.repeat(1024);
  for (let mib = 0; mib < FLOOD_MIB; mib += 1) await write(process.stdout, block);
  for (let mib = 0; mib < FLOOD_MIB; mib += 1) await write(process.stderr, block);
  await write(process.stderr, 'kit-install: last words\n');
  if (process.env.KIT_INSTALL_CODE) process.exit(Number(process.env.KIT_INSTALL_CODE));
}

/** Runs the long `mode`, after noting the installer's pid and, on Windows, the pid of the shell that runs its batch file. */
export async function longMode(mode) {
  note({ installer: process.pid, ...(process.platform === 'win32' ? { shell: process.ppid } : {}) });
  await { stream, hang, flood }[mode]();
}
