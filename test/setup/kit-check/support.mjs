// Fake kits built from the fetched kit, the rows of the kit contract document, and the kit check run as a child with a temp folder of its own.

import { CLONE, git, tempFolder } from '../../support.mjs';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bareSource } from '../support.mjs';
import { KitTree } from './tree.mjs';

const KIT_ROOT = join(CLONE, '.kit');
const SOURCE_FILES = ['kit', 'autopilot-kit.json'];
const CHECK = join(CLONE, 'setup', 'kit-check', 'check.mjs');
const CONTRACT_DOC = join(CLONE, 'references', 'kit-contract.md');
const keepLineEndings = ['-c', 'core.autocrlf=false'];
const commitIdentity = ['-c', 'user.name=t', '-c', 'user.email=t@t', ...keepLineEndings];

export const PINNED_TAG = JSON.parse(readFileSync(join(CLONE, 'scripts', 'kit', 'kit.json'), 'utf8')).tag;

export const MARKER_PREFIX = (marker) => `import { writeFileSync as ranMarker } from 'node:fs'; ranMarker(${JSON.stringify(marker)}, 'ran'); process.exit(7);`;

let base;

function baseKit() {
  if (base) return base;
  const work = join(tempFolder('kit-check-base-'), 'work');
  mkdirSync(work);
  for (const name of SOURCE_FILES) cpSync(join(KIT_ROOT, name), join(work, name), { recursive: true });
  git(['init', '-q', '-b', 'main'], work);
  git([...keepLineEndings, 'add', '-A'], work);
  execFileSync('git', [...commitIdentity, 'commit', '-q', '-m', 'kit'], { cwd: work });
  base = { objects: join(work, '.git', 'objects'), commit: git(['rev-parse', 'HEAD'], work) };
  return base;
}

/** A work repository whose main is a fake kit: the fetched kit's source files, or `files` (a map of path to text) alone, changed by `change(tree)` on its KitTree. */
export function kitWork({ files, change = () => {} } = {}) {
  const folder = tempFolder('kit-check-work-');
  const work = join(folder, 'work');
  execFileSync('git', ['init', '-q', '-b', 'main', work]);
  const tree = new KitTree(work, folder);
  if (files) tree.writeAll(new Map(Object.entries(files)));
  else {
    const { objects, commit } = baseKit();
    mkdirSync(join(work, '.git', 'objects', 'info'), { recursive: true });
    writeFileSync(join(work, '.git', 'objects', 'info', 'alternates'), `${objects}\n`);
    tree.git(['read-tree', commit]);
  }
  change(tree);
  tree.commit();
  return work;
}

/** A bare source of a fake kit (see kitWork) whose only tag is `tag`, its file URL and its tagged commit. */
export function fakeKit(tag, options) {
  const source = bareSource(kitWork(options), tag);
  return { ...source, commit: git(['rev-parse', `${tag}^{commit}`], source.bare) };
}

/** `text` with every `from` (a string, or a pattern for its first match) replaced by `to`; throws when `from` is not in it, so a moved line fails the test rather than leaving the kit as it was. */
export function swap(text, from, to) {
  const changed = typeof from === 'string' ? text.replaceAll(from, to) : text.replace(from, to);
  if (changed === text) throw new Error(`${from} is not in the text`);
  return changed;
}

/** Puts the marker prefix at the top of every `.mjs` under `prefix` in `tree`, after the shebang line when there is one. */
export function markModules(tree, prefix, marker) {
  const texts = tree.readAll(tree.paths(prefix).filter((path) => path.endsWith('.mjs')));
  for (const [path, text] of texts) {
    const shebang = text.startsWith('#!') ? text.slice(0, text.indexOf('\n') + 1) : '';
    texts.set(path, `${shebang}${MARKER_PREFIX(marker)}\n${text.slice(shebang.length)}`);
  }
  tree.writeAll(texts);
}

/** Runs the check with `args`, its TEMP, TMP and TMPDIR a fresh empty folder; answers what it printed and what it left in that folder. */
export function runCheck(args) {
  const temp = tempFolder('kit-check-temp-');
  const env = { ...process.env, GIT_ALLOW_PROTOCOL: 'file', GIT_TERMINAL_PROMPT: '0', TEMP: temp, TMP: temp, TMPDIR: temp };
  const result = spawnSync(process.execPath, [CHECK, ...args], { cwd: CLONE, env, encoding: 'utf8', windowsHide: true });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr, left: readdirSync(temp) };
}

/** The one JSON line a run printed. */
export function answerOf(run) {
  const lines = run.stdout.split('\n').filter(Boolean);
  if (lines.length !== 1 || !run.stdout.endsWith('\n')) throw new Error(`the check printed ${lines.length} lines: ${run.stdout}${run.stderr}`);
  return JSON.parse(lines[0]);
}

/** The rows of the contract table of references/kit-contract.md: the item and the files that rely on it. */
export function contractRows() {
  const text = readFileSync(CONTRACT_DOC, 'utf8').replace(/\r\n/g, '\n');
  const start = text.indexOf('\n## The contract\n');
  const end = text.indexOf('\n## ', start + 1);
  return text.slice(start, end === -1 ? undefined : end).split('\n').filter((line) => line.startsWith('| `')).map((line) => {
    const [item, relying] = line.split('|').slice(1, -1).map((cell) => cell.trim());
    return { item: item.replace(/^`|`$/g, ''), relying: [...relying.matchAll(/`([^`]+)`/g)].map((match) => match[1]) };
  });
}
