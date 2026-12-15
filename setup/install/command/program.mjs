// The program a kit's own installer names, looked for in the project or on PATH, and its start in the project with its input closed and its output on pipes.

import { spawn } from 'node:child_process';
import { accessSync, constants, statSync } from 'node:fs';
import { delimiter, join } from 'node:path';

const onWindows = process.platform === 'win32';
const SHELL_SAFE = /^[\w./:=@,+-]+$/;
const SHELL_BARRED = /["%^&|<>]/;

function isProgram(path) {
  try {
    if (!statSync(path).isFile()) return false;
    if (!onWindows) accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

/** The file `name` runs: a path from the project's root, else the first on PATH, by the endings of PATHEXT on Windows when it has none. */
export function programOf(name, root) {
  if (/[\\/]/.test(name)) return isProgram(join(root, name)) ? join(root, name) : undefined;
  const endings = onWindows && !/\.\w+$/.test(name) ? (process.env.PATHEXT ?? '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean) : [''];
  const folders = (process.env.PATH ?? '').split(delimiter).filter(Boolean);
  return folders.flatMap((folder) => endings.map((ending) => join(folder, `${name}${ending}`))).find(isProgram);
}

/** Starts `program` with `args` in `root`, its input closed and its output on pipes, through the shell only for a batch file on Windows, which runs no other way, and elsewhere as the leader of a process group of its own, so a stop reaches every process it starts; throws for a word the Windows shell cannot pass. */
export function spawnProgram(program, args, root) {
  const viaShell = onWindows && /\.(bat|cmd)$/i.test(program);
  if (viaShell && [program, ...args].some((word) => SHELL_BARRED.test(word))) throw new Error('a word of it holds a character the Windows shell cannot pass');
  const quoted = (word) => (viaShell && !SHELL_SAFE.test(word) ? `"${word}"` : word);
  return spawn(quoted(program), args.map(quoted), { cwd: root, shell: viaShell, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, detached: !onWindows });
}
