import { TEMP } from '../../.kit/kit/scripts/autopilot/test/support/temp.mjs';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { fetchAddProject, fetchKit, pinned } from './fetch.mjs';

const git = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8' });
const commit = (cwd, message) => git(['-c', 'user.name=T', '-c', 'user.email=t@example.com', 'commit', '-q', '-m', message], cwd);

function sourceWithTags() {
  const source = join(TEMP, 'source');
  mkdirSync(join(source, 'kit'), { recursive: true });
  mkdirSync(join(source, 'extra'));
  git(['init', '-q', '-b', 'main'], source);
  for (const [tag, text] of [['v1', 'first'], ['v2', 'second']]) {
    writeFileSync(join(source, 'kit', 'name.txt'), text);
    writeFileSync(join(source, 'extra', 'other.txt'), text);
    writeFileSync(join(source, 'autopilot-kit.json'), '{}');
    git(['add', '-A'], source);
    commit(source, tag);
    git(['tag', tag], source);
  }
  return source;
}

function serviceSource() {
  const service = join(TEMP, 'service');
  mkdirSync(join(service, 'scripts', 'add-project'), { recursive: true });
  mkdirSync(join(service, 'scripts', 'service'));
  mkdirSync(join(service, 'kit'));
  git(['init', '-q', '-b', 'main'], service);
  writeFileSync(join(service, 'scripts', 'add-project', 'check.sh'), 'service check');
  writeFileSync(join(service, 'scripts', 'service', 'run.sh'), 'run');
  writeFileSync(join(service, 'kit', 'name.txt'), 'not the kit');
  git(['add', '-A'], service);
  commit(service, 'service');
  git(['tag', 'first'], service);
  return service;
}

const source = sourceWithTags();
const service = serviceSource();
const addProject = { source: service, ref: 'main' };
const into = join(TEMP, 'kit-cache');

test('TC-creator-own-repo-kit-01 the pinned tag is a version tag of the kit repository and the add-project scripts come from the service', () => {
  const { source: url, tag, addProject: scripts } = pinned();
  assert.equal(url, 'https://github.com/Iskandarus/autopilot-kit.git');
  assert.match(tag, /^v\d+(\.\d+)*$/);
  assert.equal(pinned().oldTag, 'v1');
  assert.equal(scripts.source, 'https://github.com/Iskandarus/autopilot.git');
  assert.match(scripts.ref, /^[0-9a-f]{40}$/);
});

test('TC-creator-own-repo-kit-02 a fetch keeps the kit and its manifest of the tag and the add-project scripts of the service and nothing else', () => {
  assert.equal(fetchKit({ source, tag: 'v1', into, addProject }), true);
  assert.equal(readFileSync(join(into, 'kit', 'name.txt'), 'utf8'), 'first');
  assert.equal(readFileSync(join(into, 'scripts', 'add-project', 'check.sh'), 'utf8'), 'service check');
  assert.equal(existsSync(join(into, 'autopilot-kit.json')), true);
  assert.equal(existsSync(join(into, 'extra')), false);
  assert.equal(existsSync(join(into, 'scripts', 'service')), false);
  assert.equal(existsSync(join(into, '.git')), false);
  assert.equal(existsSync(`${into}.partial.add-project`), false);
});

test('TC-creator-own-repo-kit-03 a second fetch of the same tag and the same scripts clones nothing', () => {
  assert.equal(fetchKit({ source, tag: 'v1', into, addProject }), false);
});

test('TC-creator-own-repo-kit-04 another tag replaces the folder whole', () => {
  assert.equal(fetchKit({ source, tag: 'v2', into, addProject }), true);
  assert.equal(readFileSync(join(into, 'kit', 'name.txt'), 'utf8'), 'second');
});

test('TC-creator-own-repo-kit-05 a tag the source lacks fails with its name and leaves the folder as it was', () => {
  assert.throws(() => fetchKit({ source, tag: 'v9', into, addProject }), /cannot fetch the kit tag v9/);
  assert.equal(readFileSync(join(into, 'kit', 'name.txt'), 'utf8'), 'second');
  assert.equal(existsSync(`${into}.partial`), false);
});

test('TC-creator-own-repo-kit-06 the command fetches when it is started through a link to the repository', () => {
  const link = join(TEMP, 'skill-link');
  symlinkSync(fileURLToPath(new URL('../../', import.meta.url)), link, process.platform === 'win32' ? 'junction' : 'dir');
  const target = join(TEMP, 'linked-cache');
  const result = spawnSync(process.execPath, [join(link, 'scripts', 'kit', 'fetch.mjs'), '--source', source, '--add-project-source', service, '--tag', 'v1', '--into', target], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim().split('\n')[0], `kit v1 fetched into ${target}`);
  assert.equal(readFileSync(join(target, 'kit', 'name.txt'), 'utf8'), 'first');
});

test('TC-creator-own-repo-kit-07 the command also puts the old tag into old/ beside the pinned one, without the add-project scripts', () => {
  const target = join(TEMP, 'both-cache');
  const result = spawnSync(process.execPath, [fileURLToPath(new URL('./fetch.mjs', import.meta.url)), '--source', source, '--add-project-source', service, '--tag', 'v2', '--old-tag', 'v1', '--into', target], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readFileSync(join(target, 'kit', 'name.txt'), 'utf8'), 'second');
  assert.equal(readFileSync(join(target, 'old', 'kit', 'name.txt'), 'utf8'), 'first');
  assert.equal(existsSync(join(target, 'scripts', 'add-project')), false);
  assert.equal(existsSync(join(target, 'old', 'scripts')), false);
});

test('TC-creator-own-repo-kit-08 a service source with no add-project scripts fails naming them and leaves the folder as it was', () => {
  const bare = join(TEMP, 'bare-service');
  mkdirSync(bare);
  git(['init', '-q', '-b', 'main'], bare);
  writeFileSync(join(bare, 'README.md'), 'nothing');
  git(['add', '-A'], bare);
  commit(bare, 'bare');
  assert.throws(() => fetchKit({ source, tag: 'v2', into, addProject: { source: bare, ref: 'main' } }), /cannot fetch the add-project scripts of .*has no scripts\/add-project/);
  assert.equal(readFileSync(join(into, 'scripts', 'add-project', 'check.sh'), 'utf8'), 'service check');
  assert.equal(existsSync(`${into}.partial`), false);
  assert.equal(existsSync(`${into}.partial.add-project`), false);
});

test('TC-creator-own-repo-kit-09 a folder fetched with other add-project scripts is fetched again', () => {
  assert.equal(fetchKit({ source, tag: 'v2', into, addProject }), false);
  writeFileSync(join(service, 'scripts', 'add-project', 'check.sh'), 'newer');
  git(['add', '-A'], service);
  commit(service, 'newer');
  assert.equal(fetchKit({ source, tag: 'v2', into, addProject: { ...addProject, ref: 'first' } }), true);
  assert.equal(readFileSync(join(into, 'scripts', 'add-project', 'check.sh'), 'utf8'), 'service check');
  assert.equal(fetchKit({ source, tag: 'v2', into, addProject }), true);
  assert.equal(readFileSync(join(into, 'scripts', 'add-project', 'check.sh'), 'utf8'), 'newer');
});

const SERVICE_URL = 'https://github.com/Iskandarus/autopilot.git';

function movedService() {
  const moved = join(TEMP, 'moved-service');
  mkdirSync(join(moved, 'scripts', 'add-project'), { recursive: true });
  git(['init', '-q', '-b', 'main'], moved);
  git(['config', 'uploadpack.allowAnySHA1InWant', 'true'], moved);
  const commits = ['service check', 'newer'].map((text) => {
    writeFileSync(join(moved, 'scripts', 'add-project', 'check.sh'), text);
    git(['add', '-A'], moved);
    commit(moved, text);
    return git(['rev-parse', 'HEAD'], moved).trim();
  });
  return { moved, pinnedCommit: commits[0], mainCommit: commits[1] };
}

function gitEnvironment(name, target) {
  const config = join(TEMP, `${name}.gitconfig`);
  git(['config', '--file', config, `url.${target.replaceAll('\\', '/')}.insteadOf`, SERVICE_URL], TEMP);
  return { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0', GIT_CONFIG_GLOBAL: config };
}

const { moved, pinnedCommit, mainCommit } = movedService();
const noAccess = gitEnvironment('no-access', join(TEMP, 'no-such-service'));
const access = gitEnvironment('access', moved);
const fetchCommand = fileURLToPath(new URL('./fetch.mjs', import.meta.url));

test('TC-no-service-access-01 the default fetch puts the kit and its old tag in place with the service unreachable and no add-project scripts', () => {
  const target = join(TEMP, 'no-access-cache');
  const result = spawnSync(process.execPath, [fetchCommand, '--source', source, '--tag', 'v2', '--old-tag', 'v1', '--into', target], { encoding: 'utf8', env: noAccess });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  assert.deepEqual(result.stdout.trim().split(/\r?\n/), [`kit v2 fetched into ${target}`, `kit v1 fetched into ${join(target, 'old')}`]);
  assert.equal(readFileSync(join(target, 'kit', 'name.txt'), 'utf8'), 'second');
  assert.equal(readFileSync(join(target, 'old', 'kit', 'name.txt'), 'utf8'), 'first');
  assert.equal(existsSync(join(target, 'scripts', 'add-project')), false);
  assert.equal(existsSync(join(target, 'old', 'scripts', 'add-project')), false);
});

function stampedAtMain(folder) {
  fetchKit({ source, tag: 'v2', into: folder });
  mkdirSync(join(folder, 'scripts', 'add-project'), { recursive: true });
  writeFileSync(join(folder, 'scripts', 'add-project', 'check.sh'), 'from main');
  writeFileSync(join(folder, '.fetched-tag'), `${source} v2 add-project ${SERVICE_URL} main`);
}

const stampedAtPinned = (folder) => fetchKit({ source, tag: 'v2', into: folder, addProject: { source: SERVICE_URL, ref: pinnedCommit }, env: access });

test('TC-no-service-access-02 the service scripts are pinned to a commit, and a fetch at it gets that commit past a moved main and stamps it', () => {
  const { addProject: pin } = pinned();
  const folder = join(TEMP, 'pinned-kit');
  fetchKit({ source, tag: 'v2', into: folder, addProject: { source: moved, ref: pinnedCommit } });
  assert.match(pin.ref, /^[0-9a-f]{40}$/);
  assert.equal(pin.source, SERVICE_URL);
  assert.equal(readFileSync(join(folder, 'scripts', 'add-project', 'check.sh'), 'utf8'), 'service check');
  assert.ok(readFileSync(join(folder, '.fetched-tag'), 'utf8').includes(pinnedCommit));
});

const staleStamps = [
  ['stamp at commit A, new pin B', 'commit-cache', stampedAtPinned, mainCommit, 'newer'],
  ['the old stamp at main, new pin X', 'main-cache', stampedAtMain, pinnedCommit, 'service check'],
];

for (const [example, name, stamp, pin, check] of staleStamps) {
  test(`TC-no-service-access-03 a folder of the same kit tag with a stale service pin gets the scripts of the new pin once: ${example}`, () => {
    const folder = join(TEMP, name);
    stamp(folder);
    const fetch = () => fetchKit({ source, tag: 'v2', into: folder, addProject: { source: SERVICE_URL, ref: pin }, env: access });
    assert.equal(fetch(), true);
    assert.equal(readFileSync(join(folder, 'scripts', 'add-project', 'check.sh'), 'utf8'), check);
    assert.equal(readFileSync(join(folder, 'kit', 'name.txt'), 'utf8'), 'second');
    assert.equal(fetch(), false);
  });
}

test('TC-no-service-access-04 with the service unreachable a request for the add-project scripts fails in one line and leaves the folder as it was', () => {
  const folder = join(TEMP, 'unreachable-cache');
  fetchKit({ source, tag: 'v2', into: folder, env: noAccess });
  const requests = [
    () => fetchAddProject({ into: folder, source: SERVICE_URL, commit: pinnedCommit, env: noAccess }),
    () => fetchKit({ source, tag: 'v2', into: folder, addProject: { source: SERVICE_URL, ref: pinnedCommit }, env: noAccess }),
  ];
  for (const request of requests) {
    assert.throws(request, (error) => {
      assert.ok(error.message.startsWith(`cannot fetch the add-project scripts of ${SERVICE_URL} at ${pinnedCommit}: `), error.message);
      assert.equal(error.message.includes('\n'), false);
      return true;
    });
    assert.equal(readFileSync(join(folder, 'kit', 'name.txt'), 'utf8'), 'second');
    assert.equal(existsSync(join(folder, 'scripts', 'add-project')), false);
    assert.equal(existsSync(`${folder}.partial`), false);
    assert.equal(existsSync(`${folder}.partial.add-project`), false);
  }
});

function closedPort() {
  return new Promise((resolvePort) => {
    const listener = createServer();
    listener.listen(0, '127.0.0.1', () => {
      const { port } = listener.address();
      listener.close(() => resolvePort(port));
    });
  });
}

const PROXIES = /^(http_proxy|https_proxy|all_proxy|no_proxy)$/i;
const withoutProxies = (env) => ({ ...Object.fromEntries(Object.entries(env).filter(([name]) => !PROXIES.test(name))), NO_PROXY: '127.0.0.1' });
const withoutGit = (env) => ({ ...Object.fromEntries(Object.entries(env).filter(([name]) => name.toLowerCase() !== 'path')), PATH: join(TEMP, 'no-git-bin') });

const closed = await closedPort();
const lostNetwork = withoutProxies(gitEnvironment('lost-network', `http://127.0.0.1:${closed}/autopilot.git`));
const noGit = withoutGit(access);
mkdirSync(join(TEMP, 'no-git-bin'));

function foldedAtV2(name) {
  const folder = join(TEMP, name);
  fetchKit({ source, tag: 'v2', into: folder });
  return folder;
}

const serviceFetch = (folder, ref, env) => spawnSync(process.execPath, [fetchCommand, '--source', source, '--tag', 'v2', '--old-tag', 'v1', '--into', folder, '--add-project', '--add-project-ref', ref], { encoding: 'utf8', env });

test('TC-fetch-failure-cause-01 the command with a readable service fetches the kit, its old tag and the add-project scripts', () => {
  const target = join(TEMP, 'cause-cache');
  const result = spawnSync(process.execPath, [fetchCommand, '--source', source, '--tag', 'v2', '--old-tag', 'v1', '--into', target, '--add-project', '--add-project-ref', pinnedCommit], { encoding: 'utf8', env: access });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  assert.deepEqual(result.stdout.trim().split(/\r?\n/), [`kit v2 fetched into ${target}`, `kit v1 fetched into ${join(target, 'old')}`]);
  assert.equal(readFileSync(join(target, 'scripts', 'add-project', 'check.sh'), 'utf8'), 'service check');
});

const failures = [
  ['refused', 'refused-cache', noAccess, pinnedCommit, /^fatal: .*no-such-service/],
  ['lost network', 'network-cache', lostNetwork, pinnedCommit, new RegExp(String.raw`^fatal: unable to access 'http://127\.0\.0\.1:${closed}/autopilot\.git/': `)],
  ['missing commit', 'commit-missing-cache', access, 'a'.repeat(40), /^(fatal|error): .*a{40}/],
];

for (const [example, name, env, ref, line] of failures) {
  test(`TC-fetch-failure-cause-02 a failed fetch of the add-project scripts is one line with git's own cause and leaves the folder as it was: ${example}`, () => {
    const folder = foldedAtV2(name);
    const result = serviceFetch(folder, ref, env);
    const lines = result.stderr.trim().split(/\r?\n/);
    const head = `cannot fetch the add-project scripts of ${SERVICE_URL} at ${ref}: `;
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.equal(lines.length, 1, result.stderr);
    assert.ok(lines[0].startsWith(head), lines[0]);
    assert.match(lines[0].slice(head.length), line);
    assert.doesNotMatch(lines[0], /sign in|read access/);
    assert.equal(readFileSync(join(folder, 'kit', 'name.txt'), 'utf8'), 'second');
    assert.equal(existsSync(join(folder, 'scripts', 'add-project')), false);
    assert.equal(existsSync(`${folder}.partial`), false);
    assert.equal(existsSync(`${folder}.partial.add-project`), false);
  });
}

test('TC-fetch-failure-cause-03 with no git on PATH the add-project fetch and the kit fetch end their line with git is not on PATH', () => {
  const folder = foldedAtV2('no-git-folder');
  const cache = join(TEMP, 'no-git-cache');
  assert.throws(() => fetchAddProject({ into: folder, source: SERVICE_URL, commit: pinnedCommit, env: noGit }), { message: `cannot fetch the add-project scripts of ${SERVICE_URL} at ${pinnedCommit}: git is not on PATH` });
  assert.throws(() => fetchKit({ source, tag: 'v2', into: cache, env: noGit }), { message: `cannot fetch the kit tag v2 of ${source}: git is not on PATH` });
  assert.equal(readFileSync(join(folder, 'kit', 'name.txt'), 'utf8'), 'second');
  assert.equal(existsSync(join(folder, 'scripts', 'add-project')), false);
  assert.equal(existsSync(`${folder}.partial.add-project`), false);
  assert.equal(existsSync(cache), false);
  assert.equal(existsSync(`${cache}.partial`), false);
});

function sourceWithProfile() {
  const described = join(TEMP, 'described-source');
  mkdirSync(join(described, 'kit'), { recursive: true });
  git(['init', '-q', '-b', 'main'], described);
  writeFileSync(join(described, 'kit', 'name.txt'), 'described');
  writeFileSync(join(described, 'autopilot-kit.json'), '{}');
  writeFileSync(join(described, 'autopilot-kit.profile.json'), '{"described":true}');
  git(['add', '-A'], described);
  commit(described, 'described');
  git(['tag', 'described'], described);
  return described;
}

test('a fetch keeps the description at the root of a kit that carries it and fetches a kit without it as before', () => {
  const withProfile = join(TEMP, 'profile-cache');
  assert.equal(fetchKit({ source: sourceWithProfile(), tag: 'described', into: withProfile }), true);
  assert.equal(readFileSync(join(withProfile, 'autopilot-kit.profile.json'), 'utf8'), '{"described":true}');
  assert.equal(existsSync(join(withProfile, 'autopilot-kit.json')), true);
  const without = join(TEMP, 'no-profile-cache');
  assert.equal(fetchKit({ source, tag: 'v1', into: without }), true);
  assert.equal(existsSync(join(without, 'autopilot-kit.profile.json')), false);
  assert.equal(readFileSync(join(without, 'kit', 'name.txt'), 'utf8'), 'first');
});
