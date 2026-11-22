// Puts the kit at the pinned tag of the kit repository (kit/, autopilot-kit.json) and the add-project scripts of the service repository (scripts/add-project/) into .kit/.
// Needs node 18+ and git on PATH, and read access to both sources. Run it from anywhere:
// The first kit tag (oldTag of kit.json) goes the same way into `old/` of that folder, for the test of a kit too old to load a configuration; it takes no add-project scripts.
//   node scripts/kit/fetch.mjs [--source <git url or folder>] [--add-project-source <git url or folder>] [--add-project-ref <ref>] [--tag <tag>] [--old-tag <tag>] [--into <folder>]

import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const STAMP = '.fetched-tag';
const KEPT = ['kit', 'autopilot-kit.json'];
const ADD_PROJECT = 'scripts/add-project';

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

function clone(source, ref, folder) {
  const cloned = spawnSync('git', ['clone', '--quiet', '--depth', '1', '--branch', ref, source, folder], { encoding: 'utf8' });
  if (cloned.status === 0) return;
  remove(folder);
  throw new Error(cloned.stderr.trim().split('\n')[0]);
}

function copyAddProject({ source, ref }, staging) {
  const cloned = `${staging}.add-project`;
  remove(cloned);
  try {
    clone(source, ref, cloned);
    if (!existsSync(join(cloned, ADD_PROJECT))) throw new Error(`${ref} has no ${ADD_PROJECT}`);
    cpSync(join(cloned, ADD_PROJECT), join(staging, ADD_PROJECT), { recursive: true });
  } catch (error) {
    throw new Error(`cannot fetch the add-project scripts of ${source}: ${error.message}`);
  } finally {
    remove(cloned);
  }
}

/** Clones the kit tag into `into`, with the add-project scripts of `addProject` ({ source, ref }) when given, unless it already holds exactly that; returns true when it cloned. */
export function fetchKit({ source, tag, into, addProject }) {
  const stamped = `${source} ${tag} ${addProject ? `add-project ${addProject.source} ${addProject.ref}` : 'kit only'}`;
  const stamp = join(into, STAMP);
  if (existsSync(stamp) && readFileSync(stamp, 'utf8') === stamped) return false;
  const staging = `${into}.partial`;
  remove(staging);
  try {
    try {
      clone(source, tag, staging);
    } catch (error) {
      throw new Error(`cannot fetch the kit tag ${tag} of ${source}: ${error.message}`);
    }
    prune(staging, KEPT);
    if (addProject) copyAddProject(addProject, staging);
  } catch (error) {
    remove(staging);
    throw error;
  }
  writeFileSync(join(staging, STAMP), stamped);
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
    addProject: { source: option('--add-project-source', addProject.source), ref: option('--add-project-ref', addProject.ref) },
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
