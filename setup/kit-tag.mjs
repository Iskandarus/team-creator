// The kit tag the setup installs: the named tag or the newest v<n> tag of the source, a kit other than the owner's checked statically first, then checked with that tag's own loader before anything is written; the owner's kit keeps the files of that tag, whose own installer installs it.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Refusal, git } from '../.kit/kit/scripts/autopilot/kit/git.mjs';
import { MCP_FILE } from '../.kit/kit/scripts/autopilot/kit/seed/mcp.mjs';
import { readTag } from '../.kit/kit/scripts/autopilot/kit/source.mjs';
import { checkKit } from './kit-check/check.mjs';
import { isOwnersKit, kitStop } from './kit-check/named.mjs';
import { listedVersions, newerFirst } from './kit-check/version/listed.mjs';
import { SetupError } from './state.mjs';

export const KIT_SOURCE = 'https://github.com/Iskandarus/autopilot-kit.git';

const LOADER = 'scripts/autopilot/config/load.mjs';
const INSTALLER = 'scripts/autopilot/kit/kit.mjs';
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

/** The newest tag of the form v<n> or v<n>.<n> in the source. */
export function newestTag(source) {
  const { tags, reason } = listedVersions(source);
  if (reason !== undefined) throw new SetupError(`the kit source ${source} does not exist or cannot be read`);
  if (tags.size === 0) throw new SetupError(`the kit source ${source} has no tag of the form v<n>; name the tag with --ref <tag>`);
  return [...tags.keys()].sort(newerFirst)[0];
}

function fetchKit(source, tag, folder) {
  try {
    return readTag(source, tag, folder);
  } catch (error) {
    if (error instanceof Refusal) throw new SetupError(`the kit cannot be read: ${error.causes.join('; ')}`);
    throw error;
  }
}

/** The paths a fetched tag gives a project: its `kit` files, the `seeds` written where the project has none, those of both the kit's tree holds as files that run, and the hash of each of them. */
const shipsOf = ({ kit, seeds }) => ({ hashes: new Map([...kit, ...seeds].map(([path, { hash }]) => [path, hash])), kit: [...kit.keys()], seeds: [...seeds.keys(), MCP_FILE], runs: [...kit, ...seeds].filter(([, { mode }]) => mode === '100755').map(([path]) => path) });

/** `target`, the default kit an earlier run recorded, with what `checkTag` answers of its tag but the files it fetched, refused when the tag left the commit the record holds, and that tag's commit when the record holds none. */
export function withShipped(target) {
  const { fetchedFiles, ...fetched } = checkTag(target.source, target.tag, null, target.commit);
  return { ...target, ...fetched, commit: target.commit ?? fetched.commit };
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

/** The bare repository `readTag` fetched into `folder`, kept as the snapshot of the kit when it holds `commit` at `tag`. */
function snapshotOf(folder, tag, commit) {
  const bare = join(folder, 'source.git');
  const held = git(['rev-parse', '--verify', '--quiet', `refs/tags/${tag}^{commit}`], { cwd: bare });
  if (!held.ok || String(held.stdout).trim() !== commit) throw new SetupError(`the setup could not keep a snapshot of the kit at ${tag}, and nothing was written`);
  return bare;
}

/** Writes the kit files of `fetched` into the folder `kit` once, as the project would hold them, and answers that folder. */
function writtenKit(kit, fetched) {
  if (existsSync(kit)) return kit;
  for (const [path, entry] of fetched.kit) {
    mkdirSync(dirname(join(kit, path)), { recursive: true });
    writeFileSync(join(kit, path), entry.bytes);
  }
  return kit;
}

/** The installer the kit files of the owner's kit in `kit` hold, which installs that version. */
function ownInstaller(kit, tag) {
  const installer = join(kit, INSTALLER);
  if (!existsSync(installer)) throw new SetupError(`the kit at ${tag} has no ${INSTALLER}, which installs it, and nothing was written`);
  return installer;
}

/** Loads `config`, unless null for a kit without the default loader, with the loader of the kit at `tag`, refusing a commit other than `checked` when given, and refuses, naming the field, when it does not load; answers the tag's commit, the paths it `ships`, `fetchedFiles`, its files as `{kit, seeds}` with their bytes, with `checked` for a kit other than the owner's the local `snapshot` that holds exactly that commit at the tag, for the owner's kit the `installer` of that tag among its files, and `remove`, which takes what it fetched away. */
export function checkTag(source, tag, config, checked) {
  const folder = mkdtempSync(join(tmpdir(), 'creator-kit-'));
  const remove = () => rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
  try {
    const fetched = fetchKit(source, tag, folder);
    if (checked !== undefined && fetched.commit !== checked) throw new SetupError(`${movedKit(source, tag, checked, fetched.commit)}, and nothing was written`);
    const snapshot = checked === undefined || isOwnersKit(source) ? undefined : snapshotOf(folder, tag, fetched.commit);
    const kit = join(folder, 'kit');
    const installer = isOwnersKit(source) ? { installer: ownInstaller(writtenKit(kit, fetched), tag) } : {};
    const answer = { commit: fetched.commit, ships: shipsOf(fetched), fetchedFiles: { kit: new Map([...fetched.kit, ...fetched.seeds]), seeds: fetched.seeds }, snapshot, ...installer, remove };
    if (config === null) return answer;
    writtenKit(kit, fetched);
    const loader = join(kit, LOADER);
    if (!existsSync(loader)) throw new SetupError(`the kit at ${tag} has no ${LOADER}`);
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', CHECK, pathToFileURL(loader).href], { input: JSON.stringify(config), encoding: 'utf8', windowsHide: true });
    if (result.status === 0) return answer;
    const reason = result.status === REFUSED ? result.stdout.trim().replace(/^autopilot\.config\.json: /, '').replace(/\.$/, '') : `its loader failed: ${(result.stderr ?? '').trim().split('\n').at(-1)}`;
    throw new SetupError(`the kit at ${tag} does not load this project's autopilot.config.json: ${reason}`);
  } catch (error) {
    remove();
    throw error;
  }
}

/** Runs `run` with every git call it makes sending `source` to the local `snapshot`, through git's environment alone, after git confirmed it would; the environment is put back afterwards. */
export function fromSnapshot(snapshot, source, run) {
  const url = pathToFileURL(snapshot).href;
  const count = Number(process.env.GIT_CONFIG_COUNT) || 0;
  const sent = { GIT_CONFIG_COUNT: String(count + 1), [`GIT_CONFIG_KEY_${count}`]: `url.${url}.insteadOf`, [`GIT_CONFIG_VALUE_${count}`]: source };
  const saved = Object.entries(sent).map(([name]) => [name, process.env[name]]);
  Object.assign(process.env, sent);
  try {
    const rewritten = git(['ls-remote', '--get-url', source]);
    if (!rewritten.ok || String(rewritten.stdout).trim() !== url) throw new SetupError(`git does not send ${source} to the setup's snapshot of the checked kit, since a url.<base>.insteadOf of the git configuration rewrites it; the kit was not installed`);
    return run();
  } finally {
    for (const [name, value] of saved) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}
