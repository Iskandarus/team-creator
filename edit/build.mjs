// The build on a project whose main holds the creator's record: it rewrites the team files still as the creator wrote them, keeps every file the project edited or removed, and removes a dropped role's file it still owns.

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { CONFIG_FILE } from '../.kit/kit/scripts/autopilot/config/load.mjs';
import { git, headBytes } from '../build/git.mjs';
import { notIgnored } from '../build/gitignore.mjs';
import { blockingFile, hasLinkedAncestor, hashOf } from '../build/ownership.mjs';
import { LANGUAGE_ASIDE, teamFiles } from '../build/render/files.mjs';
import { configFileOf, kitFieldsToSet } from '../build/render/kit/config/file.mjs';
import { valuesIn } from '../build/render/kit/config/values.mjs';
import { pinnedSeed } from '../build/render/kit/seeds.mjs';
import { SpecError } from '../build/spec/fields.mjs';
import { profileIn } from '../build/spec/kit/kit.mjs';
import { readKitOf, refuseBeforeFetch, versionAnswer } from '../build/spec/project/described-kit.mjs';
import { stepsOf } from '../build/spec/heavy-runs.mjs';
import { answeredFields, refuseOtherSettings } from '../build/spec/kit/other-settings.mjs';
import { besideKept, usedSettings, withOwnValues } from '../build/spec/settings.mjs';
import { validSpec } from '../build/spec/validate.mjs';
import { refuseNotInstalled } from '../setup/kit-check/named.mjs';
import { earlierKit, editVersion } from './kit/version.mjs';
import { fieldsToSet, fileDiff, sectionsNotApplied } from './compare.mjs';
import { EDIT_BRANCH, TEAM_RECORD, creatorCommit, openBranches, openMessage, recordText, refuseAnotherKit, refuseMovedCopy, sameRecord } from './record.mjs';
import { EDIT_REASONS, teamState } from './state.mjs';

const plainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const README = 'README.md';
const READABLE = [EDIT_REASONS.noRecordHash, EDIT_REASONS.otherBytes, EDIT_REASONS.uncommitted];

function parsed(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const textOnMain = (root, path) => headBytes(root, path)?.toString('utf8') ?? '';

const valueOf = (text, file, key) => valuesIn(text, file.format, [key])?.get(key)?.value;

/** The number on main at the key the kit's own configuration `file` maps to the board, undefined when it maps none or holds there what a build whose recorded spec gave no board number left from the kit's starting text. */
function kitBoard(root, file, record, earlier) {
  const key = file.values.find(({ answer }) => answer === 'board.number')?.key;
  if (key === undefined) return undefined;
  const number = valueOf(textOnMain(root, file.path), file, key);
  const leftByBuild = record.spec?.project?.board?.number === undefined && valueOf(earlier?.get(file.path) ?? '', file, key) === number;
  return leftByBuild ? undefined : number;
}

/** The board of the team on main, a whole number above 0: in the kit's own configuration `profile` names, else in the default kit's; null for none. */
function boardOnMain(root, profile, record, earlier) {
  const file = configFileOf(profile);
  const number = file === null ? parsed(textOnMain(root, CONFIG_FILE))?.project?.number : kitBoard(root, file, record, earlier);
  return Number.isInteger(number) && number > 0 ? number : null;
}

const withBoardOnMain = (raw, number) => (number === null || !plainObject(raw?.project?.board) ? raw : { ...raw, project: { ...raw.project, board: { ...raw.project.board, number } } });

/** `seed` with the pinned kit's text for a seed the checked kit does not name, so one the earlier profile named costs that file alone its earlier version. */
const orPinned = (seed) => (path) => {
  try {
    return seed(path);
  } catch {
    return pinnedSeed(path);
  }
};

/** Whether the edit writes the team for another version of its kit than the one `record` names, or names one for a record that holds none. */
const movesKit = ({ kit: recorded }, { version }) => version !== undefined && (recorded === null || recorded.source !== version.source || recorded.tag !== version.tag);

/** The files as the creator wrote them from the recorded spec, on the version of the kit the record names, `earlier` as `earlierKit` gives it, or on the kit that spec names; null when they no longer fit. */
function earlierFiles(record, seed, earlier) {
  try {
    const spec = validSpec(record.spec);
    return teamFiles(earlier ? withOwnValues(spec, earlier) : spec, { aside: typeof record.files[LANGUAGE_ASIDE] === 'string', seed: orPinned(earlier?.seed ?? seed), profile: earlier?.profile ?? profileIn(record.spec) });
  } catch {
    return null;
  }
}

/** Whether the project's `CLAUDE.md` is its own: the creator's record holds no hash for it and the project has one. */
const keepsOwnClaude = (root, record) => typeof record.files['CLAUDE.md'] !== 'string' && existsSync(join(root, 'CLAUDE.md'));

const memberNames = (spec) => [...Object.keys(spec?.roles ?? {}), ...Object.keys(spec?.testers ?? {})];

function writeFile(root, path, text) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
}

/** What the creator would have changed in an edited file, against its own earlier version when that is what it wrote, else against the project's. */
function notApplied({ root, path, text, reason, hash, earlier, proposed, kitFile }) {
  if (!READABLE.includes(reason) || !existsSync(join(root, path))) return {};
  const project = readFileSync(join(root, path), 'utf8');
  const before = earlier?.get(path);
  const trusted = before !== undefined && typeof hash === 'string' && hashOf(Buffer.from(before, 'utf8')) === hash;
  const baseline = trusted ? before : project;
  writeFile(join(proposed, 'before'), path, baseline);
  writeFile(join(proposed, 'after'), path, text);
  const against = trusted ? 'creator' : 'project';
  const diff = fileDiff(root, path, join(proposed, 'before', path), join(proposed, 'after', path), against);
  if (path === CONFIG_FILE) return { against, fields: plainObject(parsed(baseline)) ? fieldsToSet(parsed(baseline), JSON.parse(text)) : null, diff };
  if (path === kitFile?.path) return { against, fields: kitFieldsToSet(kitFile, baseline, text), diff };
  return { against, sentences: path.endsWith('.md') ? sectionsNotApplied(baseline, text) : [], diff };
}

/** What the edit writes, keeps, removes and deletes, with the diffs of the edited files, decided before any file of the project changes. */
function planEdit({ root, record, files, states, proposed, earlier, kitFile }) {
  const done = { written: [], kept: [], removed: [], deleted: [], edited: [], hashes: {}, recorded: {} };
  for (const [path, text] of files) {
    const { state, reason } = states.get(path);
    if (state === 'removed') {
      done.removed.push(path);
      done.recorded[path] = record.files[path];
    } else if (state === 'edited') {
      done.kept.push(path);
      if (typeof record.files[path] === 'string') done.recorded[path] = record.files[path];
      done.edited.push({ path, reason, ...notApplied({ root, path, text, reason, hash: record.files[path], earlier, proposed, kitFile }) });
    } else {
      done.written.push(path);
      done.hashes[path] = done.recorded[path] = hashOf(Buffer.from(text, 'utf8'));
    }
  }
  for (const path of Object.keys(record.files).filter((item) => !files.has(item))) {
    const { state, reason } = states.get(path);
    if (path === README) {
      if (state !== 'removed') done.recorded[path] = record.files[path];
    } else if (state === 'unchanged') {
      done.deleted.push(path);
    } else if (state === 'edited') {
      done.kept.push(path);
      done.recorded[path] = record.files[path];
      done.edited.push({ path, reason, dropped: true });
    }
  }
  return done;
}

function applyEdit(root, files, { written, deleted }) {
  for (const path of written) writeFile(root, path, files.get(path));
  for (const path of deleted) rmSync(join(root, path), { force: true });
}

/** Writes the edit of the team into the project at `root` and answers what it did, with what the propose step needs beside it; every git call comes before the first write. */
export function buildEdit({ raw, root, record, previous }) {
  const open = openBranches(root);
  if (open.length > 0) throw new SpecError(openMessage(open));
  const answered = validSpec(raw);
  refuseAnotherKit(record, answered.kit);
  refuseMovedCopy(record, answered.kit);
  const settings = usedSettings(answered);
  refuseBeforeFetch(answered, root);
  refuseNotInstalled(settings, root);
  const version = editVersion(root, record, answered.kit);
  const read = readKitOf(answered, root, settings, version);
  refuseOtherSettings(answered, read, root, answeredFields(record.spec));
  const { seed, profile, files: kitFiles, commit } = read;
  const earlier = earlierFiles(record, seed, earlierKit(record, read));
  const built = withBoardOnMain(raw, boardOnMain(root, profile, record, earlier));
  const spec = withOwnValues(validSpec(built), read);
  const files = teamFiles(spec, { aside: keepsOwnClaude(root, record), seed, profile });
  const states = teamState(root, record.files, [...new Set([...files.keys(), ...Object.keys(record.files)])], previous);
  const writes = [...files.keys()].filter((path) => ['new', 'unchanged'].includes(states.get(path).state));
  const blocked = [...new Set([...writes, ...(hasLinkedAncestor(root, TEAM_RECORD) ? [] : [TEAM_RECORD])].map((path) => blockingFile(root, path)).filter((path) => path !== null))];
  if (blocked.length > 0) throw new SpecError(`${blocked.join(', ')}: a file stands where the team needs a folder; move it, and run the build again. Nothing was written.`);
  const described = spec.kit?.profile === undefined ? {} : { stateNotIgnored: notIgnored(root, profile.state), ...(commit === undefined ? {} : { kitCommit: commit }) };
  const base = git(['rev-parse', 'HEAD'], root);
  const proposed = mkdtempSync(join(tmpdir(), 'creator-edit-'));
  let done;
  try {
    done = planEdit({ root, record, files, states, proposed, earlier, kitFile: configFileOf(profile) });
  } finally {
    rmSync(proposed, { recursive: true, force: true, maxRetries: 3 });
  }
  const unchanged = sameRecord(record, { kit: read.version, spec: built, files: done.recorded });
  const text = unchanged ? record.text : recordText({ creator: creatorCommit(), kit: read.version, spec: built, files: done.recorded });
  const linked = hasLinkedAncestor(root, TEAM_RECORD);
  applyEdit(root, files, done);
  if (!linked) writeFile(root, TEAM_RECORD, text);
  const kept = memberNames(built);
  const droppedRoles = memberNames(record.spec).filter((name) => !kept.includes(name)).map((name) => ({ name, path: `.claude/agents/${name}.md` }));
  const { written, removed, deleted, edited, hashes } = done;
  const keptSettings = written.includes(CONFIG_FILE) ? {} : besideKept(spec, existsSync(join(root, CONFIG_FILE)) ? readFileSync(join(root, CONFIG_FILE), 'utf8') : '');
  return {
    spec: built,
    result: { mode: 'edit', branch: EDIT_BRANCH, written, kept: done.kept, removed, deleted, droppedRoles: droppedRoles.map(({ name }) => name), readme: 'body', ...versionAnswer(read), ...(movesKit(record, read) ? { kitMoved: true } : {}), ...described, ...keptSettings, ...stepsOf(spec, kitFiles) },
    stored: { hashes, edited, droppedRoles, recordHash: linked ? null : hashOf(Buffer.from(text, 'utf8')), base, kitProfile: profile, kitOwnValues: spec.ownValues },
  };
}
