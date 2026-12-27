#!/usr/bin/env node
// Renders a team from its spec into a project with the creator's record of what it wrote; nothing is written when the spec does not fit, and a file at a team path is kept unless the ownership rule gives it to the team. On a main that holds the record it edits the team instead.
//   node build/build.mjs --spec <file, or - for stdin> [--target <project folder>]; a spec file inside the project is removed once its copy is kept

import { existsSync, mkdirSync, readFileSync, realpathSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG_FILE } from '../.kit/kit/scripts/autopilot/config/load.mjs';
import { buildEdit } from '../edit/build.mjs';
import { TEAM_RECORD, committedRecord, creatorCommit, recordText } from '../edit/record.mjs';
import { refuseNotInstalled } from '../setup/kit-check/named.mjs';
import { gitCommonDir, repositoryRoot, trackedFiles } from './git.mjs';
import { gitignoreHash, teamGitignore } from './gitignore.mjs';
import { openablePlaces } from './kit-lines.mjs';
import { blockingFile, committedOf, droppedOf, hasLinkedAncestor, hashOf, ownersOf, recordedHashes } from './ownership.mjs';
import { configFileOf, kitFieldsToSet, uxConfigOf } from './render/kit/config/file.mjs';
import { teamFiles } from './render/files.mjs';
import { SPEC, SpecError } from './spec/fields.mjs';
import { stepsOf } from './spec/heavy-runs.mjs';
import { refuseOtherSettings } from './spec/kit/other-settings.mjs';
import { besideKept, usedSettings, withOwnValues } from './spec/settings.mjs';
import { refuseWideDocsExemptions } from './spec/refuse/exemptions.mjs';
import { validSpec } from './spec/validate.mjs';
import { readKitOf, refuseBeforeFetch, versionAnswer } from './spec/project/described-kit.mjs';
import { withHooksFolder } from './spec/project/hooks-folder.mjs';
import { withWorktreeInputs } from './spec/project/worktree-inputs.mjs';

export const CREATOR_FOLDER = 'autopilot/creator';
export const SPEC_COPY = `${CREATOR_FOLDER}/team-spec.json`;
export const BUILD_RESULT = `${CREATOR_FOLDER}/build-result.json`;

function readSpec(source) {
  let text;
  try {
    text = source === '-' ? readFileSync(0, 'utf8') : readFileSync(source, 'utf8');
  } catch {
    throw new SpecError(`${SPEC}: the file cannot be read.`);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new SpecError(`${SPEC}: the file is not valid JSON.`);
  }
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

function readText(path) {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return '';
  }
}

/** The settings of the kit's own configuration of `profile`, or of `autopilot.config.json` for its UX answers, the team needs and the project's own file there, `kept`, does not hold as `files` has them; none when the team writes that file. */
function kitSettingsOf(root, profile, kept, files) {
  const file = configFileOf(profile) ?? uxConfigOf(profile);
  if (file === null || !kept.includes(file.path)) return {};
  const after = files.get(file.path);
  const fields = kitFieldsToSet(file, readText(join(root, file.path)), after) ?? kitFieldsToSet(file, '', after);
  return { kitSettings: fields.filter(({ removed }) => !removed) };
}

function writeDecisions(spec, common) {
  const folder = join(common, 'autopilot', 'decisions');
  const written = [];
  for (const [name, entries] of Object.entries(spec.decisions)) {
    const path = join(folder, `${name}.md`);
    if (entries.length === 0 || (existsSync(path) && readFileSync(path, 'utf8').trim() !== '')) continue;
    mkdirSync(folder, { recursive: true });
    writeFileSync(path, entries.map((entry) => `- ${entry}\n`).join(''));
    written.push(name);
  }
  return written;
}

const readmeOf = (spec) => `# ${spec.project.name}\n\n${spec.readme ?? spec.project.summary}\n`;

/** The text of the creator's record of `files`, or null when the build writes none: no file of the team, or a linked folder on its way. */
const recordOf = (root, files) => (Object.keys(files.files).length === 0 || hasLinkedAncestor(root, TEAM_RECORD) ? null : recordText({ ...files, creator: creatorCommit() }));

function writeRecord(root, text) {
  mkdirSync(dirname(join(root, TEAM_RECORD)), { recursive: true });
  writeFileSync(join(root, TEAM_RECORD), text);
  return hashOf(Buffer.from(text, 'utf8'));
}

/** The lines .gitignore gains so git sees the team and the kit's `places` and ignores the autopilot's state, or the ones an earlier build of this worktree added while the file is still as it left it. */
function gitignoreOf(root, paths, previous, profile, places) {
  const added = teamGitignore(root, paths, profile, places);
  if (added.length > 0) return added;
  return previous?.gitignore && previous.gitignore.hash === gitignoreHash(root) ? previous.gitignore.added : [];
}

function firstBuild(raw, root, previous) {
  const answered = validSpec(raw);
  const settings = usedSettings(answered);
  refuseBeforeFetch(answered, root);
  refuseNotInstalled(settings, root);
  const read = readKitOf(answered, root, settings);
  refuseOtherSettings(answered, read, root);
  const spec = withOwnValues(answered, read);
  const { seed, profile, files: kitFiles, commit, ships = [], version } = read;
  const tracked = trackedFiles(root);
  const owned = new Set(ownersOf(root, previous, [...teamFiles(spec, { aside: true, seed, profile }).keys(), 'README.md']).owner.map(({ path }) => path));
  const projectHas = (path) => owned.has(path);
  const files = teamFiles(spec, { aside: projectHas('CLAUDE.md') && !(previous?.written ?? []).includes('CLAUDE.md'), seed, profile });
  const readme = tracked.length === 0 && !projectHas('README.md') ? 'written' : 'body';
  if (readme === 'written') files.set('README.md', readmeOf(spec));
  const keptSettings = projectHas(CONFIG_FILE) ? besideKept(spec, readText(join(root, CONFIG_FILE))) : {};
  const blocked = [...[...files.keys()].filter((path) => !projectHas(path)), ...(hasLinkedAncestor(root, TEAM_RECORD) ? [] : [TEAM_RECORD])].map((path) => blockingFile(root, path)).filter((path) => path !== null);
  if (blocked.length > 0) throw new SpecError(`${[...new Set(blocked)].join(', ')}: a file stands where the team needs a folder; move it, and run the build again. Nothing was written.`);
  const toWrite = [...files].filter(([path]) => !projectHas(path));
  const written = toWrite.map(([path]) => path);
  const kept = [...files.keys()].filter(projectHas);
  const hashes = Object.fromEntries(toWrite.map(([path, text]) => [path, hashOf(Buffer.from(text, 'utf8'))]));
  const record = recordOf(root, { spec: raw, kit: version, files: { ...hashes } });
  const committed = committedOf(root, previous, kept);
  const dropped = droppedOf(root, previous, files);
  const gitignoreAdded = gitignoreOf(root, [...written, ...(record === null ? [] : [TEAM_RECORD])], previous, profile, openablePlaces(root, ships, tracked));
  for (const [path, text] of toWrite) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  const recordHash = record === null ? null : writeRecord(root, record);
  for (const path of committed) hashes[path] = recordedHashes(previous)[path];
  const gitignore = gitignoreAdded.length === 0 ? null : { added: gitignoreAdded, hash: gitignoreHash(root) };
  return { spec: raw, result: { written, kept, readme, gitignoreAdded, ...versionAnswer(read), ...(commit === undefined ? {} : { kitCommit: commit }), ...kitSettingsOf(root, profile, kept, files), ...keptSettings, ...stepsOf(spec, kitFiles) }, stored: { hashes, dropped, recordHash, gitignore, kitProfile: profile, kitOwnValues: spec.ownValues } };
}

/** Writes the team, or its edit when main holds the creator's record, into the project at `root` and the first decisions beside its run journal, and answers what it did. */
export function buildTeam(given, root) {
  const common = gitCommonDir(root);
  const { spec: withHooks, role: hooksRole } = withHooksFolder(given);
  const { spec: raw, added } = withWorktreeInputs(withHooks, root);
  refuseWideDocsExemptions(raw?.form, trackedFiles(root));
  const previous = readJson(join(common, BUILD_RESULT));
  const record = committedRecord(root);
  const { spec, result, stored } = record === null ? firstBuild(raw, root, previous) : buildEdit({ raw, root, record, previous });
  const answer = { ...result, worktreeCopyAdded: added, hooksFolderAddedTo: hooksRole, decisions: writeDecisions(validSpec(spec), common) };
  mkdirSync(join(common, CREATOR_FOLDER), { recursive: true });
  writeFileSync(join(common, SPEC_COPY), `${JSON.stringify(spec, null, 2)}\n`);
  writeFileSync(join(common, BUILD_RESULT), `${JSON.stringify({ ...answer, ...stored }, null, 2)}\n`);
  return answer;
}

function option(args, name) {
  const at = args.indexOf(name);
  return at === -1 ? undefined : args[at + 1];
}

function main(args) {
  const source = option(args, '--spec');
  if (source === undefined) {
    console.error('Usage: node build/build.mjs --spec <file, or - for stdin> [--target <project folder>]');
    return 2;
  }
  const root = repositoryRoot(resolve(option(args, '--target') ?? '.'));
  if (root === null) {
    console.error('The target is not a git repository.');
    return 1;
  }
  try {
    const result = buildTeam(readSpec(source), root);
    const inProject = source !== '-' && !relative(root, resolve(source)).startsWith('..') && !isAbsolute(relative(root, resolve(source)));
    if (inProject) unlinkSync(resolve(source));
    console.log(JSON.stringify({ ok: true, ...result, specMoved: inProject }));
    return 0;
  } catch (error) {
    if (!(error instanceof SpecError)) throw error;
    console.error(error.message);
    return 1;
  }
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) process.exitCode = main(process.argv.slice(2));
