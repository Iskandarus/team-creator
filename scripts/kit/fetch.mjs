// Puts the kit at the pinned tag of the kit repository (kit/, autopilot-kit.json) into .kit/, and on request the add-project scripts of the service repository (scripts/add-project/) at its pinned commit.
// Needs node 18+ and git on PATH; the kit repository is public, the service repository is read only with --add-project. Run it from anywhere:
// The first kit tag (oldTag of kit.json) goes the same way into `old/` of that folder, for the test of a kit too old to load a configuration; it takes no add-project scripts.
//   node scripts/kit/fetch.mjs [--source <git url or folder>] [--tag <tag>] [--old-tag <tag>] [--into <folder>] [--add-project [--add-project-source <git url or folder>] [--add-project-ref <commit>]]

import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const STAMP = '.fetched-tag';
const KEPT = ['kit', 'autopilot-kit.json'];
const ADD_PROJECT = 'scripts/add-project';
const KIT_ONLY = 'kit only';
const NO_KIT = 'no kit';

/** A failed fetch of the add-project scripts; `reason` is `unreadable` when git could not read the commit, `missing` when it has no scripts. */
export class AddProjectError extends Error {
  constructor(source, commit, reason, detail) {
    super(`cannot fetch the add-project scripts of ${source} at ${commit}: ${detail}`);
    Object.assign(this, { source, commit, reason });
  }
}

function prune(folder, kept) {
  for (const name of readdirSync(folder)) {
    if (kept.includes(name)) continue;
    const inside = kept.filter((path) => path.startsWith(`${name}/`)).map((path) => path.slice(name.length + 1));
    if (inside.length > 0) prune(join(folder, name), inside);
    else rmSync(join(folder, name), { recursive: true, force: true, maxRetries: 3 });
  }
}

const remove = (folder) => rmSync(folder, { recursive: true, force: true, maxRetries: 3 });

export const pinned = () => JSON.parse(readFileSync(join(ROOT, 'scripts', 'kit', 'kit.json'), 'utf8'));

const readStamp = (into) => (existsSync(join(into, STAMP)) ? readFileSync(join(into, STAMP), 'utf8') : '');

function kitPart(stamp) {
  if (stamp.endsWith(` ${KIT_ONLY}`)) return stamp.slice(0, -KIT_ONLY.length - 1);
  const service = stamp.lastIndexOf(' add-project ');
  return service < 0 ? stamp : stamp.slice(0, service);
}

const servicePart = (source, commit) => `add-project ${source} ${commit}`;

function firstError(stderr) {
  const lines = stderr.trim().split(/\r?\n/);
  return lines.find((line) => /^(fatal|error):/.test(line)) ?? lines[0];
}

function git(args, env) {
  const ran = spawnSync('git', args, { encoding: 'utf8', env: { GIT_TERMINAL_PROMPT: '0', ...env } });
  if (ran.status !== 0) throw new Error(ran.error ? ran.error.message : firstError(ran.stderr ?? ''));
}

function clone(source, tag, folder, env) {
  try {
    git(['clone', '--quiet', '--depth', '1', '--branch', tag, source, folder], env);
  } catch (error) {
    remove(folder);
    throw error;
  }
}

function checkout(source, commit, folder, env) {
  git(['init', '--quiet', folder], env);
  git(['-C', folder, 'remote', 'add', 'origin', source], env);
  git(['-C', folder, 'fetch', '--quiet', '--depth', '1', 'origin', commit], env);
  git(['-C', folder, '-c', 'advice.detachedHead=false', 'checkout', '--quiet', 'FETCH_HEAD'], env);
}

function checkoutAddProject({ source, commit, env }, folder) {
  try {
    checkout(source, commit, folder, env);
  } catch (error) {
    throw new AddProjectError(source, commit, 'unreadable', error.message);
  }
  if (!existsSync(join(folder, ADD_PROJECT))) throw new AddProjectError(source, commit, 'missing', `${commit} has no ${ADD_PROJECT}`);
}

function withAddProject(scripts, into, use) {
  const folder = `${into}.partial.add-project`;
  remove(folder);
  try {
    checkoutAddProject(scripts, folder);
    use(join(folder, ADD_PROJECT));
  } finally {
    remove(folder);
  }
}

const copy = (from, to) => cpSync(from, to, { recursive: true });

/** Puts the add-project scripts of `commit` of `source` into `<into>/scripts/add-project`, unless the stamp of `into` says they are there; returns true when it fetched. */
export function fetchAddProject({ into, source, commit, env = process.env }) {
  const stamp = readStamp(into);
  const kit = stamp ? kitPart(stamp) : NO_KIT;
  const wanted = `${kit} ${servicePart(source, commit)}`;
  if (stamp === wanted && existsSync(join(into, ADD_PROJECT))) return false;
  withAddProject({ source, commit, env }, into, (fetched) => {
    mkdirSync(into, { recursive: true });
    writeFileSync(join(into, STAMP), `${kit} ${KIT_ONLY}`);
    remove(join(into, ADD_PROJECT));
    copy(fetched, join(into, ADD_PROJECT));
    writeFileSync(join(into, STAMP), wanted);
  });
  return true;
}

/** Clones the kit tag into `into` unless its stamp names that tag, then adds the scripts of `addProject` ({ source, ref }) when given; returns true when it fetched. */
export function fetchKit({ source, tag, into, addProject, env = process.env }) {
  const kit = `${source} ${tag}`;
  const scripts = addProject && { source: addProject.source, commit: addProject.ref, env };
  if (kitPart(readStamp(into)) === kit) return scripts ? fetchAddProject({ into, ...scripts }) : false;
  const staging = `${into}.partial`;
  remove(staging);
  try {
    try {
      clone(source, tag, staging, env);
    } catch (error) {
      throw new Error(`cannot fetch the kit tag ${tag} of ${source}: ${error.message}`);
    }
    prune(staging, KEPT);
    if (scripts) withAddProject(scripts, into, (fetched) => copy(fetched, join(staging, ADD_PROJECT)));
  } catch (error) {
    remove(staging);
    throw error;
  }
  writeFileSync(join(staging, STAMP), `${kit} ${scripts ? servicePart(scripts.source, scripts.commit) : KIT_ONLY}`);
  remove(into);
  renameSync(staging, into);
  return true;
}

function main(args) {
  const option = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
  const { source, tag, oldTag, addProject } = pinned();
  const settings = {
    source: option('--source', source),
    tag: option('--tag', tag),
    into: resolve(option('--into', join(ROOT, '.kit'))),
    addProject: args.includes('--add-project') ? { source: option('--add-project-source', addProject.source), ref: option('--add-project-ref', addProject.ref) } : undefined,
  };
  const old = { source: settings.source, tag: option('--old-tag', oldTag), into: join(settings.into, 'old') };
  try {
    for (const each of [settings, old]) {
      const cloned = fetchKit(each);
      console.log(cloned ? `kit ${each.tag} fetched into ${each.into}` : `kit ${each.tag} already in ${each.into}`);
    }
    return 0;
  } catch (error) {
    console.error(error.message);
    return 1;
  }
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) process.exitCode = main(process.argv.slice(2));
