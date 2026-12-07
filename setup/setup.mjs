#!/usr/bin/env node
// Sets a project up for the autopilot after the owner merged its team: the board, the kit the team spec or --from names on a pull request of its own, and the first roadmap. A second run does only what is missing.
//   node setup/setup.mjs [--target <project folder>] [--from <kit source>] [--ref <tag>] [--base main]

import { readFileSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG_FILE } from '../.kit/kit/scripts/autopilot/config/load.mjs';
import { LOCK_FILE } from '../.kit/kit/scripts/autopilot/kit/project.mjs';
import { SPEC_COPY } from '../build/build.mjs';
import { git, gitCommonDir, repositoryRoot, trackedFiles } from '../build/git.mjs';
import { BOARD_TO_COME, withBoard } from '../build/render/config.mjs';
import { SpecError } from '../build/spec/fields.mjs';
import { validSpec } from '../build/spec/validate.mjs';
import { changesBesideHeld, heldPaths, setUpBoard } from './board.mjs';
import { waitOutRateLimits } from './github/rate-limits.mjs';
import { KIT_SOURCE, checkTag, checkedCommit, newestTag } from './kit-tag.mjs';
import { proposeKit } from './kit-branch.mjs';
import { registrationBlock } from './register/block.mjs';
import { fileRoadmap } from './roadmap.mjs';
import { SetupError, setupState } from './state.mjs';

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

function teamOf(root, base, common) {
  const branch = git(['branch', '--show-current'], root);
  if (branch !== base) throw new SetupError(`The project is on ${branch || 'a detached HEAD'}, not ${base}; switch it back to ${base} first.`);
  const tracked = trackedFiles(root);
  const trackedHeld = heldPaths(root).filter((path) => tracked.includes(path));
  if (trackedHeld.length > 0) throw new SetupError(`git tracks ${trackedHeld.join(', ')}, where the kit keeps card values on disk: stop that with git rm --cached ${trackedHeld.map((path) => `"${path}"`).join(' ')} and a commit, and the next run puts the values back; nothing was changed.`);
  const changed = changesBesideHeld(root);
  if (changed.length > 0) throw new SetupError(`Uncommitted changes: ${changed.join(', ')}. Commit or remove them first; nothing was changed.`);
  const raw = readJson(join(common, SPEC_COPY));
  if (raw === null) throw new SetupError("No team was built here: run the build and the propose steps, and merge the team's pull request first.");
  if (!tracked.includes(CONFIG_FILE)) throw new SetupError(`${CONFIG_FILE} is not on ${base}: merge the team's pull request first.`);
  const config = readJson(join(root, CONFIG_FILE));
  if (config === null) throw new SetupError(`${CONFIG_FILE} on ${base} is not valid JSON.`);
  try {
    return { spec: validSpec(raw), raw: config };
  } catch (error) {
    if (error instanceof SpecError) throw new SetupError(error.message);
    throw error;
  }
}

/** The kit to install: the spec's `kit`, which a differing `from` or `ref` contradicts, else `from` (by default the owner's kit) at `ref`. */
function namedKit(kit, { from, ref }) {
  if (kit === null) return { source: from ?? KIT_SOURCE, ref };
  if (from !== undefined && from !== kit.source) throw new SetupError(`the team spec names the kit ${kit.source}; --from names ${from}`);
  if (ref !== undefined && ref !== kit.ref) throw new SetupError(`the team spec names the tag ${kit.ref}; --ref names ${ref}`);
  return kit;
}

/** Runs every step of the setup on the project at `root`, saying each thing it did with `say`; a pause for a rate limit goes to `sleep`. */
export async function setUp(root, { base = 'main', source: from, ref: givenRef, say = console.log, sleep } = {}) {
  const common = gitCommonDir(root);
  const { spec, raw } = teamOf(root, base, common);
  const { source, ref } = namedKit(spec.kit, { from, ref: givenRef });
  const record = setupState(common);
  const { state } = record;
  process.env.GH_REPO = raw.repository;
  const kitDone = Boolean(state.kit) || trackedFiles(root).includes(LOCK_FILE);
  const tag = state.kit?.tag ?? (kitDone ? null : ref ?? newestTag(source));
  const checked = kitDone ? undefined : checkedCommit(source, tag);
  const kit = kitDone ? { commit: state.kit?.commit, remove: () => {} } : checkTag(source, tag, withBoard(raw, state.board?.number ?? raw.project?.number ?? BOARD_TO_COME), checked);
  const restore = waitOutRateLimits({ say, sleep });
  try {
    const { board, guide } = setUpBoard({ root, raw, spec, record, say, sleep });
    const registration = spec.owner.channel === 'bot' ? registrationBlock(spec, board.number) : [];
    proposeKit({ root, base, raw, target: { source: state.kit?.source ?? source, tag, commit: kit.commit, snapshot: kit.snapshot, board }, record, guide, registration, say });
    await fileRoadmap({ root, spec, record, say });
  } finally {
    restore();
    kit.remove();
  }
}

/** The lines of an error message, the kit's kept stderr among them, trimmed and joined with one space. */
const detailLines = (message) => String(message).split('\n').map((line) => line.trim()).filter(Boolean).join(' ');

function option(args, name, fallback) {
  const at = args.indexOf(name);
  return at === -1 ? fallback : args[at + 1];
}

async function main(args) {
  const root = repositoryRoot(resolve(option(args, '--target', '.')));
  if (root === null) {
    console.error('The target is not a git repository.');
    return 1;
  }
  try {
    await setUp(root, { base: option(args, '--base', 'main'), source: option(args, '--from'), ref: option(args, '--ref') });
    return 0;
  } catch (error) {
    await new Promise(setImmediate);
    if (error instanceof SetupError) console.error(error.message);
    else console.error(`The setup stopped: ${detailLines(error.message)}; what it did is kept, and a second run goes on from there.`);
    return 1;
  }
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) process.exitCode = await main(process.argv.slice(2));
