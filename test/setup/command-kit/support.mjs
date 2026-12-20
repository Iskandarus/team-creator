// The kit of the setup's tests that its own installer installs: its source tagged v3, the stand-in installer and uv on PATH logging each call, and the project built and merged on it.

import { git, tempFolder } from '../../support.mjs';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { commitFiles, goProject, loopSpec, mergedTeam } from '../../build/described-kit/support.mjs';
import { KEYS } from '../kit-profile/support.mjs';
import { namedSetup } from '../named-kit/support.mjs';

export const RUN = 'kit-install v3 --yes';
export const OUTSIDE = 'uv tool install kit-tool==3.0.0';
export const ENV_LOCAL = '.env.local';
export const ENV_TEXT = 'TOKEN_NAME=from-before\n';
export const OUTSIDE_LINE = 'Steps outside the project, for the owner to run by hand; the setup runs none of them:';
export const RUNNING_LINE = `Running the kit's own installer in the project: ${RUN}`;
export const INSTALLER_LINE = 'kit-install: the kit is in place';

/** What the stand-in installer writes into its folder, by path. */
export const INSTALLED = { 'bin/kit.sh': '#!/bin/sh\necho kit\n', 'tasks.md': '- [ ] one\n', '.claude/skills/kit/SKILL.md': '# The kit\n' };

/** The long modes of the stand-in installer, which it loads only when one is asked for. */
const LONG_MODES = pathToFileURL(join(import.meta.dirname, 'limit', 'modes.mjs')).href;

const INSTALLER = `import { execFileSync } from 'node:child_process';
import { appendFileSync, chmodSync, cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
appendFileSync(process.env.SHIM_LOG, JSON.stringify({ name: 'kit-install', argv: process.argv.slice(2), cwd: process.cwd() }) + '\\n');
const write = (path, text) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  if (path.includes('/hooks/')) chmodSync(path, 0o755);
};
const files = ${JSON.stringify(INSTALLED)};
const mode = process.env.KIT_INSTALL_MODE ?? 'install';
write('bin/kit.sh', files['bin/kit.sh']);
if (process.env.KIT_INSTALL_PLACED) {
  const folder = process.env.AUTOPILOT_RESOURCES_DIR;
  write(join(folder, 'resources', 'marker'), 'placed');
  appendFileSync(process.env.SHIM_LOG, JSON.stringify({ name: 'kit-install-placed', folder }) + '\\n');
  console.log(process.env.KIT_INSTALL_PLACED + folder);
  console.error(process.env.KIT_INSTALL_PLACED + folder);
}
if (process.env.KIT_INSTALL_SEE) appendFileSync(process.env.SHIM_LOG, JSON.stringify({ name: 'kit-install-saw', entries: readdirSync(process.env.KIT_INSTALL_SEE) }) + '\\n');
if (process.env.KIT_INSTALL_COPIES) {
  const common = process.env.KIT_INSTALL_COPIES;
  const filesOf = (folder) => readdirSync(folder, { recursive: true, withFileTypes: true }).filter((entry) => !entry.isDirectory()).map((entry) => join(entry.parentPath, entry.name)).map((file) => [relative(folder, file).replaceAll('\\\\', '/'), readFileSync(file, 'utf8'), statSync(file).mode & 0o777]);
  const copies = readdirSync(common).filter((name) => name.startsWith('creator-ignored-')).map((name) => filesOf(join(common, name)).sort());
  appendFileSync(process.env.SHIM_LOG, JSON.stringify({ name: 'kit-install-copies', copies }) + '\\n');
}
const back = JSON.parse(process.env.KIT_INSTALL_BACK ?? '[]').map((path) => [path, statSync(path)]);
for (const path of JSON.parse(process.env.KIT_INSTALL_REMOVE ?? '[]')) rmSync(path, { recursive: true });
for (const [path, text] of Object.entries(JSON.parse(process.env.KIT_INSTALL_EXTRA ?? '{}'))) write(path, text);
for (const [path, target] of Object.entries(JSON.parse(process.env.KIT_INSTALL_LINKS ?? '{}'))) {
  mkdirSync(dirname(path), { recursive: true });
  symlinkSync(target, path, 'junction');
}
for (const [path, target] of Object.entries(JSON.parse(process.env.KIT_INSTALL_SYMLINKS ?? '{}'))) {
  mkdirSync(dirname(path), { recursive: true });
  symlinkSync(target, path, 'dir');
}
const copied = process.env.KIT_INSTALL_COPY;
if (copied) {
  cpSync(copied, '.', { recursive: true });
  for (const entry of readdirSync(copied, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())) {
    const from = join(entry.parentPath, entry.name);
    chmodSync(relative(copied, from), statSync(from).mode & 0o777);
  }
}
for (const path of JSON.parse(process.env.KIT_INSTALL_LATER ?? '[]')) utimesSync(path, statSync(path).atime, new Date(statSync(path).mtimeMs + 10000));
for (const [path, stat] of back) utimesSync(path, stat.atime, stat.mtime);
for (const args of JSON.parse(process.env.KIT_INSTALL_GIT ?? '[]')) execFileSync('git', args);
for (const [folder, flag] of JSON.parse(process.env.KIT_INSTALL_FLAG_UNDER ?? '[]')) execFileSync('git', ['update-index', '-z', flag, '--stdin'], { input: execFileSync('git', ['ls-files', '-z', '--', folder]) });
if (process.env.KIT_INSTALL_TAGS) appendFileSync(process.env.SHIM_LOG, JSON.stringify({ name: 'kit-install-tags', listed: execFileSync('git', ['ls-files', '-v', '--', ...JSON.parse(process.env.KIT_INSTALL_TAGS)], { encoding: 'utf8' }) }) + '\\n');
if (mode === 'fail') {
  console.error(process.env.KIT_INSTALL_ERROR);
  process.exit(Number(process.env.KIT_INSTALL_CODE));
}
if (['stream', 'hang', 'flood'].includes(mode)) await (await import(${JSON.stringify(LONG_MODES)})).longMode(mode);
if (mode === 'ask') {
  let answer = '';
  for await (const chunk of process.stdin) answer += chunk;
  if (answer.trim() === '') {
    console.error('kit-install: no answer');
    process.exit(1);
  }
}
for (const path of ['tasks.md', '.claude/skills/kit/SKILL.md']) write(path, files[path]);
for (const path of JSON.parse(process.env.KIT_INSTALL_CHMOD ?? '[]')) chmodSync(path, 0o755);
for (const path of JSON.parse(process.env.KIT_INSTALL_READ_ONLY ?? '[]')) chmodSync(path, 0o444);
if (mode === 'commit') {
  execFileSync('git', ['add', '-A']);
  execFileSync('git', ['-c', 'user.name=k', '-c', 'user.email=k@k', 'commit', '-q', '-m', 'kit']);
}
console.log(${JSON.stringify(INSTALLER_LINE)});
`;

const UV = `import { appendFileSync } from 'node:fs';
appendFileSync(process.env.SHIM_LOG, JSON.stringify({ name: 'uv', argv: process.argv.slice(2), cwd: process.cwd() }) + '\\n');
`;

/** Puts the node script `text` on `folder` as the program `name`. */
function shim(folder, name, text) {
  writeFileSync(join(folder, `${name}.mjs`), text);
  if (process.platform === 'win32') {
    writeFileSync(join(folder, `${name}.cmd`), `@"${process.execPath}" "%~dp0${name}.mjs" %*\r\n`);
    return;
  }
  writeFileSync(join(folder, name), `#!/bin/sh\nexec "${process.execPath}" "$(dirname "$0")/${name}.mjs" "$@"\n`);
  chmodSync(join(folder, name), 0o755);
}

/** The source of the kit: bin/kit.sh, tasks.md and `files` (path to text) in one commit tagged v3, those of `running` with the mode of a file that runs, set through stdin, as a bare and its file URL. */
export function commandKit({ running = [], files = new Map() } = {}) {
  const folder = tempFolder('command-kit-');
  const work = join(folder, 'work');
  const bare = join(folder, 'kit.git');
  git(['init', '-q', '-b', 'main', work], folder);
  for (const [path, text] of [['bin/kit.sh', INSTALLED['bin/kit.sh']], ['tasks.md', INSTALLED['tasks.md']], ...files]) {
    mkdirSync(join(work, path, '..'), { recursive: true });
    writeFileSync(join(work, path), text);
  }
  git(['-c', 'core.autocrlf=false', 'add', '-A'], work);
  if (running.length > 0) execFileSync('git', ['update-index', '-z', '--chmod=+x', '--stdin'], { cwd: work, input: running.join('\0') });
  git(['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'kit'], work);
  git(['tag', 'v3'], work);
  git(['clone', '-q', '--bare', '--no-local', pathToFileURL(work).href, bare], folder);
  return { bare, url: pathToFileURL(bare).href, commit: git(['rev-parse', 'v3^{commit}'], bare) };
}

/** The profile of the command kit `kit` at v3, with `changes` over its fields. */
export const commandProfile = (kit, changes = {}) => ({
  source: kit.url,
  pin: { tag: 'v3' },
  install: { way: 'command', run: RUN, outside: [OUTSIDE] },
  capabilities: {
    ...Object.fromEntries(KEYS.map((key) => [key, 'lacks'])),
    start: { commands: [{ run: './bin/kit.sh', held: 'bin/kit.sh' }] },
    tasks: { files: ['tasks.md'] },
  },
  ...changes,
});

/** The loop spec on the command kit `kit` at v3, its profile changed by `changes`. */
export const commandSpec = (kit, changes) => loopSpec({ source: kit.url, ref: 'v3', profile: commandProfile(kit, changes) });

/** The project after the build of `spec` and the owner's merge, with an ignored .env.local from before. */
export function mergedWithEnv(spec) {
  const project = goProject();
  commitFiles(project.repo, { '.gitignore': `${ENV_LOCAL}\n` }, 'Ignore the local settings');
  const merged = mergedTeam(spec, project);
  writeFileSync(join(merged.repo, ENV_LOCAL), ENV_TEXT);
  return merged;
}

/** The stand-in gh of the setup with the installer and uv before it on PATH, unless `withoutShims`, logging to `shimLog`, and `extra` beside them. */
export function commandSetup(extra = {}, { withoutShims = false } = {}) {
  const folder = tempFolder('command-shims-');
  const shimLog = join(folder, 'calls.log');
  shim(folder, 'kit-install', INSTALLER);
  shim(folder, 'uv', UV);
  const fake = namedSetup({}, { SHIM_LOG: shimLog, ...extra });
  if (!withoutShims) fake.env.PATH = `${folder}${delimiter}${fake.env.PATH}`;
  return { ...fake, shimLog };
}

/** The calls the shims logged, each as `{name, argv, cwd}`. */
export const shimCalls = (log) => (existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line)) : []);
