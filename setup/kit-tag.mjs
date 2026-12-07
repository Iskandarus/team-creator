// The kit tag the setup installs: the named tag or the newest v<n> tag of the source, a kit other than the owner's checked statically first, then checked with that tag's own loader before anything is written.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Refusal, git, lines } from '../.kit/kit/scripts/autopilot/kit/git.mjs';
import { readTag } from '../.kit/kit/scripts/autopilot/kit/source.mjs';
import { checkKit } from './kit-check/check.mjs';
import { isOwnersKit, kitStop } from './kit-check/named.mjs';
import { SetupError } from './state.mjs';

export const KIT_SOURCE = 'https://github.com/Iskandarus/autopilot-kit.git';

const VERSION_TAG = /^refs\/tags\/v(\d+(?:\.\d+)*)$/;
const LOADER = 'scripts/autopilot/config/load.mjs';
const REFUSED = 3;
const CHECK = `
const { validConfig } = await import(process.argv[1]);
let text = '';
for await (const chunk of process.stdin) text += chunk;
try {
  validConfig(JSON.parse(text));
} catch (error) {
  if (error?.constructor?.name !== 'ConfigError') throw error;
  process.stdout.write(error.message);
  process.exit(${REFUSED});
}
`;

const newer = (a, b) => {
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    if ((a[index] ?? 0) !== (b[index] ?? 0)) return (b[index] ?? 0) - (a[index] ?? 0);
  }
  return 0;
};

/** The newest tag of the form v<n> or v<n>.<n> in the source. */
export function newestTag(source) {
  const listed = git(['ls-remote', '--tags', source]);
  if (!listed.ok) throw new SetupError(`the kit source ${source} does not exist or cannot be read`);
  const versions = lines(listed.stdout).map((line) => line.split('\t')[1]?.match(VERSION_TAG)?.[1]).filter(Boolean).map((version) => version.split('.').map(Number));
  if (versions.length === 0) throw new SetupError(`the kit source ${source} has no tag of the form v<n>; name the tag with --ref <tag>`);
  return `v${versions.sort(newer)[0].join('.')}`;
}

function fetchKit(source, tag, folder) {
  try {
    return readTag(source, tag, folder);
  } catch (error) {
    if (error instanceof Refusal) throw new SetupError(`the kit cannot be read: ${error.causes.join('; ')}`);
    throw error;
  }
}

/** The commit the static check passed at `tag` of a kit other than the owner's, which is not checked; a kit that fails stops with the check's line. */
export function checkedCommit(source, tag) {
  if (isOwnersKit(source)) return undefined;
  const answer = checkKit(source, tag);
  if (!answer.ok) throw new SetupError(kitStop(answer));
  return answer.commit;
}

/** The line of a kit whose tag left the commit the setup checked. */
export const movedKit = (source, tag, checked, now) => `the kit at ${tag} of ${source} moved after its check (checked ${checked}, now ${now})`;

/** Loads `config` with the loader of the kit at `tag`, refusing a commit other than `checked` when given, and refuses, naming the field, when it does not load; answers the tag's commit. */
export function checkTag(source, tag, config, checked) {
  const folder = mkdtempSync(join(tmpdir(), 'creator-kit-'));
  try {
    const fetched = fetchKit(source, tag, folder);
    if (checked !== undefined && fetched.commit !== checked) throw new SetupError(`${movedKit(source, tag, checked, fetched.commit)}, and nothing was written`);
    const kit = join(folder, 'kit');
    for (const [path, entry] of fetched.kit) {
      mkdirSync(dirname(join(kit, path)), { recursive: true });
      writeFileSync(join(kit, path), entry.bytes);
    }
    const loader = join(kit, LOADER);
    if (!existsSync(loader)) throw new SetupError(`the kit at ${tag} has no ${LOADER}`);
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', CHECK, pathToFileURL(loader).href], { input: JSON.stringify(config), encoding: 'utf8', windowsHide: true });
    if (result.status === 0) return fetched.commit;
    const reason = result.status === REFUSED ? result.stdout.trim().replace(/^autopilot\.config\.json: /, '').replace(/\.$/, '') : `its loader failed: ${(result.stderr ?? '').trim().split('\n').at(-1)}`;
    throw new SetupError(`the kit at ${tag} does not load this project's autopilot.config.json: ${reason}`);
  } finally {
    rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
  }
}
