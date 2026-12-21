#!/usr/bin/env node
// Reads the team a project already has, and changes nothing: its roles, testers and rule sections, the example kits installed in it, the version of the kit the team was written for and the one installed, the folders no role and no kit covers, and which team files are as the creator's record holds them.
//   node edit/read.mjs [--target <project folder>]; prints one JSON line

import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG_FILE } from '../.kit/kit/scripts/autopilot/config/load.mjs';
import { LOCK_FILE } from '../.kit/kit/scripts/autopilot/kit/project.mjs';
import { BUILD_RESULT } from '../build/build.mjs';
import { gitCommonDir, headPaths, repositoryRoot, trackedFiles } from '../build/git.mjs';
import { isTeamPath } from '../build/render/files.mjs';
import { kitLockOf } from './kit/lock.mjs';
import { lockedVersion } from './kit/version.mjs';
import { kitOf } from '../build/render/kit/value.mjs';
import { SpecError } from '../build/spec/fields.mjs';
import { givesProfile, readableProfile } from '../build/spec/kit/kit.mjs';
import { ProfileError, readProfile } from '../setup/kit-check/profile/format.mjs';
import { exampleProfiles, kitFilesOf, marksTracked } from '../setup/kit-check/profile/project/marks.mjs';
import { LACKS } from '../setup/kit-check/profile/capabilities.mjs';
import { TEAM_RECORD, committedRecord, openBranches } from './record.mjs';
import { pathsIn, teamState } from './state.mjs';

const TEMPLATE = fileURLToPath(new URL('../templates/claude.md', import.meta.url));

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

const headings = (text) => [...text.replace(/\r\n/g, '\n').matchAll(/^## (.+)$/gm)].map(([, title]) => title.trim());

/** The sections of the project's CLAUDE.md that are not the sections every team's CLAUDE.md has. */
function ruleSections(root) {
  const every = new Set(headings(readText(TEMPLATE)).filter((title) => !title.includes('{{')));
  return headings(readText(join(root, 'CLAUDE.md'))).filter((title) => !every.has(title));
}

const foldersIn = (role) => (Array.isArray(role?.folders) ? role.folders : []);

const rolesIn = (roles, folders) => Object.fromEntries(Object.entries(roles ?? {}).map(([name, role]) => [name, folders(role)]));

const recordedFolders = (role) => foldersIn(role).filter((folder) => typeof folder === 'string').map((folder) => (folder.endsWith('/') ? folder : `${folder}/`));

/** Whether only the recorded `spec` names the team: it describes its kit, and that kit has no default configuration or the project no file of one. */
function isNamedByRecord(root, spec) {
  if (!givesProfile(spec?.kit)) return false;
  const profile = readableProfile(spec);
  return !existsSync(join(root, CONFIG_FILE)) || (profile !== null && !kitOf(profile).own.config);
}

/** The roles with their folders and the testers of the team, of the default kit's configuration or of the recorded `spec`. */
function membersOf(root, spec) {
  if (isNamedByRecord(root, spec)) return { roles: rolesIn(spec.roles, recordedFolders), testers: spec.kit.profile?.capabilities?.testers === LACKS ? [] : Object.keys(spec.testers ?? {}) };
  const config = readJson(join(root, CONFIG_FILE));
  return { roles: rolesIn(config?.roles, foldersIn), testers: Object.values(config?.testers ?? {}).map((tester) => tester?.agent).filter((agent) => typeof agent === 'string') };
}

/** The example kits whose marks are among the `committed` paths of HEAD, each with its source and marks. */
const installedKits = (committed) => exampleProfiles(readProfile).filter(({ profile }) => marksTracked(profile, committed)).map(({ example, profile }) => ({ example, source: profile.source, marks: profile.marks }));

function uncovered(tracked, roles, others) {
  const folders = Object.values(roles).flat();
  const outside = tracked.filter((path) => path.includes('/') && !others.has(path) && !folders.some((folder) => path.startsWith(folder)));
  return [...new Set(outside.map((path) => `${path.split('/')[0]}/`))].sort();
}

/** The tag of the kit the team of `record` was written for and the tag of the one the project's lock on HEAD names, each null when there is none to tell. */
function kitVersionOf(root, record, kitLock) {
  const installed = lockedVersion(root)?.tag ?? (kitLock?.kind === 'other' ? kitLock.tag : null);
  return { recorded: record?.kit?.tag ?? null, installed };
}

/** What the project at `root` holds of a team, read from its files and the creator's record on HEAD; a file of the kit's lock is the team's only where the record lists it. */
export function readTeam(root) {
  const record = committedRecord(root);
  const files = record?.files ?? {};
  const tracked = trackedFiles(root);
  const kit = readJson(join(root, LOCK_FILE))?.files ?? {};
  const paths = [...new Set([...Object.keys(files), ...tracked.filter((path) => isTeamPath(path) && !Object.hasOwn(kit, path))])].sort();
  const states = teamState(root, files, paths, readJson(join(gitCommonDir(root), BUILD_RESULT)));
  const { roles, testers } = membersOf(root, record?.spec);
  const kitLock = kitLockOf(tracked.includes(LOCK_FILE) ? readText(join(root, LOCK_FILE)) : null);
  const kits = installedKits(headPaths(root));
  const others = new Set([...paths, TEAM_RECORD, LOCK_FILE, ...Object.keys(kit), ...kits.flatMap(({ marks }) => kitFilesOf(marks, tracked))]);
  return {
    mode: record === null ? 'build' : 'edit',
    record: record === null ? null : { path: TEAM_RECORD, creator: record.creator },
    openBranches: openBranches(root),
    roles,
    testers,
    ruleSections: ruleSections(root),
    kits,
    kitLock,
    kitVersion: kitVersionOf(root, record, kitLock),
    uncovered: uncovered(tracked, roles, others),
    edited: [...states].filter(([, item]) => item.state === 'edited').map(([path, { reason }]) => ({ path, reason })),
    removed: pathsIn(states, 'removed'),
    unchanged: pathsIn(states, 'unchanged'),
  };
}

function main(args) {
  const at = args.indexOf('--target');
  const root = repositoryRoot(resolve(at === -1 ? '.' : args[at + 1]));
  if (root === null) {
    console.error('The target is not a git repository.');
    return 1;
  }
  try {
    console.log(JSON.stringify(readTeam(root)));
    return 0;
  } catch (error) {
    if (!(error instanceof SpecError) && !(error instanceof ProfileError)) throw error;
    console.error(error.message);
    return 1;
  }
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) process.exitCode = main(process.argv.slice(2));
