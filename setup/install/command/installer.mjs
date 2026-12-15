// The kit of a profile installed by its own installer: the program `install.run` names, run once in the project with its input closed after the owner's go, and the files it wrote taken from what changed there.

import { spawnSync } from 'node:child_process';
import { accessSync, constants, lstatSync, readFileSync, readlinkSync, statSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { LOCK_FILE, lockBytes } from '../../../.kit/kit/scripts/autopilot/kit/project.mjs';
import { sha256 } from '../../../.kit/kit/scripts/autopilot/kit/source.mjs';
import { gitCommonDir, ignoredNames, trackedFiles, tryGit } from '../../../build/git.mjs';
import { hides } from '../../kit-check/profile/state.mjs';
import { SetupError, lastLine } from '../../state.mjs';
import { differences, filesUnder, keepIgnored } from './project-files.mjs';
import { ignoredStop } from '../texts.mjs';

const onWindows = process.platform === 'win32';
const SHELL_SAFE = /^[\w./:=@,+-]+$/;
const SHELL_BARRED = /["%^&|<>]/;

export const OUTSIDE_LINE = 'Steps outside the project, for the owner to run by hand; the setup runs none of them:';

/** The lines that name the steps `outside` the project for the owner, none for none. */
export const outsideLines = (outside) => (outside.length === 0 ? [] : [OUTSIDE_LINE, ...outside.map((step) => `- ${step}`)]);

/** The stop of a run without the owner's go on a kit its own installer `run` installs. */
export const noGo = ({ run, tag, source }) => `The kit is installed by its own installer, which the setup runs only after the owner's go: ${run}, at ${tag} of ${source}. Run the setup again with --run-installer once the owner says go; nothing was changed.`;

const failure = (run, problem) => new SetupError(`the kit's installer ${run} ${problem}`);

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
function programOf(name, root) {
  if (/[\\/]/.test(name)) return isProgram(join(root, name)) ? join(root, name) : undefined;
  const endings = onWindows && !/\.\w+$/.test(name) ? (process.env.PATHEXT ?? '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean) : [''];
  const folders = (process.env.PATH ?? '').split(delimiter).filter(Boolean);
  return folders.flatMap((folder) => endings.map((ending) => join(folder, `${name}${ending}`))).find(isProgram);
}

/** Runs `program` with `args` in `root`, its input closed, through the shell only for a batch file on Windows, which runs no other way. */
function spawnProgram(program, args, root) {
  const viaShell = onWindows && /\.(bat|cmd)$/i.test(program);
  if (viaShell && [program, ...args].some((word) => SHELL_BARRED.test(word))) return { error: new Error('a word of it holds a character the Windows shell cannot pass') };
  const quoted = (word) => (viaShell && !SHELL_SAFE.test(word) ? `"${word}"` : word);
  return spawnSync(quoted(program), args.map(quoted), { cwd: root, shell: viaShell, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', windowsHide: true, maxBuffer: 1 << 26 });
}

const branchRefs = (root) => tryGit(['for-each-ref', '--format=%(refname) %(objectname)', 'refs/heads/'], root).stdout;

const headOf = (root) => tryGit(['rev-parse', 'HEAD'], root).stdout;

/** Puts back every branch the installer moved, made or deleted, as `refs` listed them; answers the steps that failed. */
function refsBack(root, refs, gitOk) {
  const before = new Map(refs.split('\n').filter(Boolean).map((line) => line.split(' ')));
  const now = new Map(branchRefs(root).split('\n').filter(Boolean).map((line) => line.split(' ')));
  const failed = [];
  for (const [ref, object] of before) if (now.get(ref) !== object && !gitOk(['update-ref', ref, object])) failed.push(`put back ${ref}`);
  for (const ref of now.keys()) if (!before.has(ref) && !gitOk(['update-ref', '-d', ref])) failed.push(`delete ${ref}`);
  return failed;
}

/** Whether `path` lies in a state folder of the kit, as git reads that line of the project's .gitignore. */
const inState = (path, state) => state.some((folder) => hides(folder, path));

function hashOf(root, path) {
  const file = join(root, path);
  return sha256(lstatSync(file).isSymbolicLink() ? Buffer.from(readlinkSync(file)) : readFileSync(file));
}

/** The paths the installer wrote that the kit commit takes: what it created and git does not ignore, and the tracked files it changed; a lock of its own, an ignored file of the project it changed or an ignored path it created outside the kit's state folders stops the setup. */
function written(root, run, { created, changed }, { tracked, state }) {
  if (created.includes(LOCK_FILE) || changed.includes(LOCK_FILE)) throw failure(run, `wrote ${LOCK_FILE}, where the setup keeps the lock of the kit`);
  const owners = changed.filter((path) => !tracked.has(path));
  const ignored = new Set(ignoredNames(root, [...created, ...owners]));
  const refused = (paths) => paths.filter((path) => ignored.has(path) && !inState(path, state));
  const had = refused(owners);
  if (had.length > 0) throw failure(run, `changed ${had.join(', ')}, which the project ignores and had before it ran; the setup put back what the project had there and takes no such file`);
  const shipped = refused(created);
  if (shipped.length > 0) throw new SetupError(ignoredStop(shipped));
  return { files: created.filter((path) => !ignored.has(path)), changed: changed.filter((path) => tracked.has(path)) };
}

/** Runs the kit's own installer of `target` in the project at `root` and writes the lock of what it created; `undo` gets what an undo removes and puts back. Answers the lines to say and the paths of the kit commit. */
export function installByCommand(root, { run, source, tag, commit, state = [] }, undo, say) {
  const [name, ...args] = run.trim().split(/\s+/);
  const program = programOf(name, root);
  if (program === undefined) throw failure(run, `could not start: ${name} is not a program ${/[\\/]/.test(name) ? 'in the project' : 'on PATH'}`);
  const tracked = new Set(trackedFiles(root));
  const refs = branchRefs(root);
  const head = headOf(root);
  const before = filesUnder(root);
  const kept = keepIgnored(root, gitCommonDir(root));
  undo.discard = kept.discard;
  undo.refsBack = (gitOk) => refsBack(root, refs, gitOk);
  undo.putBack = () => kept.putBack(differences(before, filesUnder(root)).changed.filter((path) => !tracked.has(path))).map((path) => `put back ${path}`);
  say(`Running the kit's own installer in the project: ${run}`);
  const result = spawnProgram(program, args, root);
  const found = differences(before, filesUnder(root));
  undo.fresh = found.created;
  for (const line of String(result.stdout ?? '').split(/\r?\n/).filter(Boolean)) say(line);
  for (const line of String(result.stderr ?? '').split(/\r?\n/).filter(Boolean)) console.error(line);
  if (result.error) throw failure(run, `could not start: ${result.error.message}`);
  if (result.status !== 0) throw failure(run, `exited with ${result.status ?? result.signal}: ${lastLine(String(result.stderr ?? ''))}`);
  if (branchRefs(root) !== refs || headOf(root) !== head) throw failure(run, 'made a commit of its own, which the setup does not take');
  const { files, changed } = written(root, run, found, { tracked, state });
  writeFileSync(join(root, LOCK_FILE), lockBytes({ source, tag, commit, files: Object.fromEntries(files.map((path) => [path, hashOf(root, path)])) }));
  const out = [`Installed the kit at ${tag} of ${source} by its own installer: ${files.join(', ') || 'no file'}, with its lock ${LOCK_FILE}.`];
  if (changed.length > 0) out.push(`The installer also changed ${changed.join(', ')}, which the project tracks; the kit's pull request holds them.`);
  return { out, paths: [...files, ...changed, LOCK_FILE], files, changed };
}
