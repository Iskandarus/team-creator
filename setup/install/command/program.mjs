// The program a kit's own installer names, looked for in the project or on PATH, and its run in the project with its input closed.

import { spawnSync } from 'node:child_process';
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

/** Runs `program` with `args` in `root`, its input closed, through the shell only for a batch file on Windows, which runs no other way. */
export function spawnProgram(program, args, root) {
  const viaShell = onWindows && /\.(bat|cmd)$/i.test(program);
  if (viaShell && [program, ...args].some((word) => SHELL_BARRED.test(word))) return { error: new Error('a word of it holds a character the Windows shell cannot pass') };
  const quoted = (word) => (viaShell && !SHELL_SAFE.test(word) ? `"${word}"` : word);
  return spawnSync(quoted(program), args.map(quoted), { cwd: root, shell: viaShell, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', windowsHide: true, maxBuffer: 1 << 26 });
}
