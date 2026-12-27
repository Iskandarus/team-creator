#!/usr/bin/env node
// Sets a project up for the autopilot after the owner merged its team: the board, the kit the team spec or --from names on a pull request of its own, and the first roadmap, each when the kit has a use for it. A second run does only what is missing.
//   node setup/setup.mjs [--target <project folder>] [--from <kit source>] [--ref <tag>] [--base main] [--run-installer] [--installer-limit <seconds>]

import { readFileSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG_FILE } from '../.kit/kit/scripts/autopilot/config/load.mjs';
import { LOCK_FILE, TEAM_RECORD } from '../.kit/kit/scripts/autopilot/kit/project.mjs';
import { BUILD_RESULT, SPEC_COPY } from '../build/build.mjs';
import { git, gitCommonDir, repositoryRoot, trackedFiles } from '../build/git.mjs';
import { BOARD_TO_COME, withBoard } from '../build/render/config.mjs';
import { uxFields } from '../build/render/ux/settings.mjs';
import { SpecError } from '../build/spec/fields.mjs';
import { builtProfile } from '../build/spec/kit/kit.mjs';
import { withoutFields } from '../build/spec/kit/other-settings.mjs';
import { withoutKnownTiers } from '../build/spec/kit/role-tiers.mjs';
import { validSpec } from '../build/spec/validate.mjs';
import { changesBesideHeld, heldPaths, setUpBoard } from './board.mjs';
import { kitBoardOnMain, setUpKitBoard } from './board/kit.mjs';
import { waitOutRateLimits } from './github/rate-limits.mjs';
import { KIT_SOURCE, checkTag, checkedCommit, withShipped } from './kit-tag.mjs';
import { proposeKit, setupBranchExists } from './kit-branch.mjs';
import { isOwnersKit } from './kit-check/named.mjs';
import { marksTracked } from './kit-check/profile/project/marks.mjs';
import { quietGit } from './install/command/git-folder.mjs';
import { noGo, outsideLines } from './install/command/installer.mjs';
import { INSTALLER_LIMIT } from './install/command/run/run.mjs';
import { describedKit } from './install/described.mjs';
import { refuseCaseClash, refuseLinks, refuseOtherBytes, refuseRecorded, sharedCopied } from './install/copy.mjs';
import { refuseFlagged, writtenPaths } from './install/flagged-paths.mjs';
import { machineLines } from './install/manifest/machine.mjs';
import { refuseShippedAgents } from './install/manifest/own-installer.mjs';
import { versionToInstall } from './install/manifest/version.mjs';
import { NO_BOARD, OWN_BOARD, setsUpBoard, stepsOf } from './install/steps.mjs';
import { copiedSharedLine, presentLine, presentRegistrationLine } from './install/texts.mjs';
import { registrationBlock } from './register/block.mjs';
import { REGISTER } from './register/register.mjs';
import { fileRoadmap } from './roadmap.mjs';
import { SetupError, detailLines, setupState, stopLines } from './state.mjs';
import { dropKeptCopies } from './undo/kept.mjs';

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

function validated(raw) {
  try {
    return validSpec(raw);
  } catch (error) {
    if (error instanceof SpecError) throw new SetupError(error.message);
    throw error;
  }
}

/** The team the owner merged on `base`: its spec, the steps its kit has a use for, `raw`, the configuration of the default kit's loader, null for a kit without it, and `kitBoard`, the board of a kit that keeps its number in a file of its own, null for another kit; `state` is the setup record. */
function teamOf(root, base, common, state) {
  const branch = git(['branch', '--show-current'], root);
  if (branch !== base) throw new SetupError(`The project is on ${branch || 'a detached HEAD'}, not ${base}; switch it back to ${base} first.`);
  const tracked = trackedFiles(root);
  const trackedHeld = heldPaths(root).filter((path) => tracked.includes(path));
  if (trackedHeld.length > 0) throw new SetupError(`git tracks ${trackedHeld.join(', ')}, where the kit keeps card values on disk: stop that with git rm --cached ${trackedHeld.map((path) => `"${path}"`).join(' ')} and a commit, and the next run puts the values back; nothing was changed.`);
  const changed = changesBesideHeld(root);
  if (changed.length > 0) throw new SetupError(`Uncommitted changes: ${changed.join(', ')}. Commit or remove them first; nothing was changed.`);
  const raw = readJson(join(common, SPEC_COPY));
  if (raw === null) throw new SetupError("No team was built here: run the build and the propose steps, and merge the team's pull request first.");
  const spec = validated(raw);
  const steps = stepsOf(spec);
  const file = steps.config ? CONFIG_FILE : TEAM_RECORD;
  if (!tracked.includes(file)) throw new SetupError(`${file} is not on ${base}: merge the team's pull request first.`);
  if (!steps.config) return { spec, steps, raw: null, kitBoard: steps.kitBoard && kitBoardOnMain(root, spec, steps.kitBoard, base, Boolean(state.board)) };
  const config = readJson(join(root, CONFIG_FILE));
  if (config === null) throw new SetupError(`${CONFIG_FILE} on ${base} is not valid JSON.`);
  return { spec, steps, raw: config, kitBoard: null };
}

/** `raw`, the configuration on main, as the creator's pinned loader reads it: without the fields only the kit of `spec` knows, by the description the build in `common` read it by. */
function asPinnedReads(raw, spec, common) {
  const fields = [...Object.keys(spec.otherSettings), ...uxFields(builtProfile(readJson(join(common, SPEC_COPY)), readJson(join(common, BUILD_RESULT))))];
  return withoutKnownTiers(withoutFields(raw, fields));
}

/** The kit to install: the spec's `kit`, which a differing `from` or `ref` contradicts, else `from` (by default the owner's kit) at `ref`. */
function namedKit(kit, { from, ref }) {
  if (kit === null) return { source: from ?? KIT_SOURCE, ref };
  if (from !== undefined && from !== kit.source) throw new SetupError(`the team spec names the kit ${kit.source}; --from names ${from}`);
  if (ref !== undefined && ref !== kit.ref) throw new SetupError(`the team spec names ${kit.ref === undefined ? `the commit ${kit.commit}` : `the tag ${kit.ref}`}; --ref names ${ref}`);
  return kit;
}

const NOTHING_FETCHED = { commit: undefined, remove: () => {} };

const NOT_INSTALLED = { ...NOTHING_FETCHED, installs: false };

/** Whether `kit`, the spec's, is checked against its profile rather than taken as the default kit is: every described kit but the default kit's source installed by its manifest. */
const checksProfile = (kit) => kit?.profile !== undefined && !(isOwnersKit(kit.source) && kit.profile.install.way === 'manifest');

/** The kit the setup installs, checked with `config` unless the record or main holds it, its lock or every mark of its profile; a recorded foreign kit installed again is checked afresh against its recorded commit, and a kit to copy is compared with the project's files first, after none of its files is found on a path the creator's record lists, no path of the project differs from one it writes or needs only in case, and the folders on the way to where it is copied and the paths it writes are found to be no links. A path the setup writes, `own` its own steps' (see writtenPaths), that the clone marks for git to take as unchanged stops it too, and so does an agent file the owner's kit ships that the creator's record lists or the project tracks with other bytes. Before an install the steps outside the project are said, and a kit its own installer installs stops there without the owner's `go`. */
function kitToInstall(root, state, kit, { config, own, go, say }) {
  const target = chosenKit(root, state, kit, config);
  if (target.installs === false) return target;
  try {
    if (target.files !== undefined) {
      const written = [...target.files.keys(), LOCK_FILE];
      refuseRecorded(root, target.files, target);
      refuseCaseClash(root, written, trackedFiles(root));
      refuseLinks(root, kit.profile?.install.into, target.files, written);
    }
    refuseFlagged(root, writtenPaths(root, target, own));
    refuseShippedAgents(root, target);
    if (target.files !== undefined) refuseOtherBytes(root, target.files, target);
    for (const line of [...outsideLines(kit.profile?.install.outside ?? []), ...machineLines(target)]) say(line);
    if (target.way === 'command' && !go) throw new SetupError(noGo(target));
  } catch (error) {
    target.remove();
    throw error;
  }
  return target;
}

function chosenKit(root, state, kit, config) {
  if (state.kit) {
    const { source: recorded, tag, commit, way } = state.kit;
    const installsAgain = !state.kit.pr && !trackedFiles(root).includes(LOCK_FILE) && !setupBranchExists(root);
    if (!installsAgain) return { source: recorded, tag, way, ...NOT_INSTALLED, commit };
    if (checksProfile(kit) && kit.source === recorded) return describedKit(kit, config, commit);
    if (isOwnersKit(recorded)) return withShipped({ source: recorded, tag, ...NOTHING_FETCHED, commit });
    return { source: recorded, tag, ...checkTag(recorded, tag, config, commit ?? checkedCommit(recorded, tag)) };
  }
  if (trackedFiles(root).includes(LOCK_FILE)) return { source: kit.source, tag: null, ...NOT_INSTALLED };
  if (kit.profile !== undefined && marksTracked(kit.profile, trackedFiles(root))) return { source: kit.source, tag: kit.ref ?? null, ...NOT_INSTALLED, present: kit.profile.marks };
  if (checksProfile(kit)) return describedKit(kit, config);
  return versionToInstall(root, kit, config);
}

/** `record` whose save gives the copy of `kit` the setup has just recorded the `shared` files every agent reads that it writes, and says them, so the kit's pull request lists them at its top, a second run's included. */
function sharedOnRecord(record, kit, shared, say) {
  if (shared.length === 0) return record;
  const save = () => {
    const recorded = record.state.kit;
    if (recorded?.way === 'copy' && recorded.commit === kit.commit && recorded.shared === undefined) {
      recorded.shared = shared;
      say(copiedSharedLine(shared));
    }
    record.save();
  };
  return { ...record, save };
}

/** Takes the default board or the one a kit keeps the number of in its own configuration, when the kit has a use for it, and else says why the setup makes none. */
function boardOf(steps, step) {
  if (steps.board === 'default') return setUpBoard(step);
  if (steps.board === 'mapped') return setUpKitBoard(step);
  step.say(steps.board === 'none' ? NO_BOARD : OWN_BOARD);
  return { board: null, guide: [] };
}

/** Says that the kit of `marks` is in the project already and, when the team registers in the autopilot service, that `register` hands the block no kit pull request carries. */
function sayPresent(marks, register, say) {
  say(presentLine(marks));
  if (register !== null) say(presentRegistrationLine(register));
}

/** Runs every step of the setup on the project at `root`, saying each thing it did with `say`; a pause for a rate limit goes to `sleep`, `runInstaller` is the owner's go for a kit its own installer installs, and `installerLimit` the seconds that installer may run. */
export async function setUp(root, { base = 'main', source: from, ref: givenRef, runInstaller = false, installerLimit = INSTALLER_LIMIT, say = console.log, sleep } = {}) {
  const common = gitCommonDir(root);
  dropKeptCopies(common, root);
  const record = setupState(common);
  const { state } = record;
  const { spec, steps, raw, kitBoard } = teamOf(root, base, common, state);
  const named = namedKit(spec.kit, { from, ref: givenRef });
  process.env.GH_REPO = spec.project.repository;
  const config = raw === null ? null : withBoard(raw, state.board?.number ?? raw.project?.number ?? BOARD_TO_COME);
  const list = steps.entry === null || spec.firstTasks.length === 0 ? null : { ...steps.entry, tasks: spec.firstTasks };
  const own = { boardFile: setsUpBoard(steps.board) ? steps.kitBoard?.path ?? CONFIG_FILE : null, taskFile: list?.path ?? null };
  const kit = kitToInstall(root, state, named, { config, own, go: runInstaller, say });
  let restore = () => {};
  const quiet = quietGit();
  try {
    restore = waitOutRateLimits({ say, sleep });
    const { board, guide } = boardOf(steps, { root, raw: raw === null ? null : asPinnedReads(raw, spec, common), spec, kitBoard, record, say, sleep });
    const registration = spec.owner.channel === 'bot' && steps.asks ? registrationBlock(spec, board?.number) : [];
    const { remove, ...installed } = kit;
    const shared = kit.files === undefined ? [] : sharedCopied(kit.files, trackedFiles(root));
    if (kit.present) sayPresent(kit.present, registration.length > 0 ? `node ${REGISTER} --target ${root}` : null, say);
    else await proposeKit({ root, base, raw, target: { ...installed, board, kitBoard, list, own, loaded: config !== null, updates: steps.updates, quiet: quiet.on, limit: installerLimit }, record: sharedOnRecord(record, kit, shared, say), guide, registration, say });
    await fileRoadmap({ root, spec, record, say, steps });
  } finally {
    restore();
    quiet.off();
    kit.remove();
  }
}

function option(args, name, fallback) {
  const at = args.indexOf(name);
  return at === -1 ? fallback : args[at + 1];
}

/** The seconds of --installer-limit in `args`, decimals allowed, the default without it; anything but a number above 0 is refused. */
function installerLimit(args) {
  if (!args.includes('--installer-limit')) return INSTALLER_LIMIT;
  const given = option(args, '--installer-limit') ?? '';
  if (!/^(\d+\.?\d*|\.\d+)$/.test(given) || Number(given) <= 0) throw new SetupError(`--installer-limit takes a number of seconds above 0, not "${given}"; nothing was changed.`);
  return Number(given);
}

async function main(args) {
  const root = repositoryRoot(resolve(option(args, '--target', '.')));
  if (root === null) {
    console.error('The target is not a git repository.');
    return 1;
  }
  try {
    await setUp(root, { base: option(args, '--base', 'main'), source: option(args, '--from'), ref: option(args, '--ref'), runInstaller: args.includes('--run-installer'), installerLimit: installerLimit(args) });
    return 0;
  } catch (error) {
    await new Promise(setImmediate);
    if (error instanceof SetupError) console.error(stopLines(error).join('\n'));
    else console.error(`The setup stopped: ${detailLines(error.message)}; what it did is kept, and a second run goes on from there.`);
    return 1;
  }
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) process.exitCode = await main(process.argv.slice(2));
