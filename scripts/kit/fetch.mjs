// Puts the parts of the autopilot at the pinned tag that the creator reads (kit/, autopilot-kit.json, scripts/add-project/) into .kit/.
// Needs node 18+ and git on PATH, and read access to the source. Run it from anywhere:
// The first kit tag (oldTag of kit.json) goes the same way into `old/` of that folder, for the test of a kit too old to load a configuration.
//   node scripts/kit/fetch.mjs [--source <git url or folder>] [--tag <tag>] [--old-tag <tag>] [--into <folder>]

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const STAMP = '.fetched-tag';
const KEPT = ['kit', 'autopilot-kit.json', 'scripts/add-project'];

function prune(folder, kept) {
  for (const name of readdirSync(folder)) {
    if (kept.includes(name)) continue;
    const inside = kept.filter((path) => path.startsWith(`${name}/`)).map((path) => path.slice(name.length + 1));
    if (inside.length > 0) prune(join(folder, name), inside);
    else rmSync(join(folder, name), { recursive: true, force: true, maxRetries: 3 });
  }
}

export const pinned = () => JSON.parse(readFileSync(join(ROOT, 'scripts', 'kit', 'kit.json'), 'utf8'));

/** Clones the tag into `into` unless it already holds that tag; returns true when it cloned. */
export function fetchKit({ source, tag, into }) {
  const stamp = join(into, STAMP);
  if (existsSync(stamp) && readFileSync(stamp, 'utf8') === `${source} ${tag} parts`) return false;
  const staging = `${into}.partial`;
  rmSync(staging, { recursive: true, force: true });
  const cloned = spawnSync('git', ['clone', '--quiet', '--depth', '1', '--branch', tag, source, staging], { encoding: 'utf8' });
  if (cloned.status !== 0) {
    rmSync(staging, { recursive: true, force: true });
    throw new Error(`cannot fetch the kit tag ${tag} of ${source}: ${cloned.stderr.trim().split('\n')[0]}`);
  }
  prune(staging, KEPT);
  writeFileSync(join(staging, STAMP), `${source} ${tag} parts`);
  rmSync(into, { recursive: true, force: true, maxRetries: 3 });
  renameSync(staging, into);
  return true;
}

function main(args) {
  const option = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
  const { source, tag, oldTag } = pinned();
  const settings = { source: option('--source', source), tag: option('--tag', tag), into: resolve(option('--into', join(ROOT, '.kit'))) };
  const old = { ...settings, tag: option('--old-tag', oldTag), into: join(settings.into, 'old') };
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
