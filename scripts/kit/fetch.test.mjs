import { TEMP } from '../../.kit/kit/scripts/autopilot/test/support/temp.mjs';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { fetchKit, pinned } from './fetch.mjs';

const git = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8' });

function sourceWithTags() {
  const source = join(TEMP, 'source');
  mkdirSync(join(source, 'kit'), { recursive: true });
  mkdirSync(join(source, 'scripts', 'add-project'), { recursive: true });
  mkdirSync(join(source, 'scripts', 'service'));
  mkdirSync(join(source, 'extra'));
  git(['init', '-q', '-b', 'main'], source);
  for (const [tag, text] of [['v1', 'first'], ['v2', 'second']]) {
    writeFileSync(join(source, 'kit', 'name.txt'), text);
    writeFileSync(join(source, 'extra', 'other.txt'), text);
    writeFileSync(join(source, 'scripts', 'add-project', 'check.sh'), text);
    writeFileSync(join(source, 'scripts', 'service', 'run.sh'), text);
    writeFileSync(join(source, 'autopilot-kit.json'), '{}');
    git(['add', '-A'], source);
    git(['-c', 'user.name=T', '-c', 'user.email=t@example.com', 'commit', '-q', '-m', tag], source);
    git(['tag', tag], source);
  }
  return source;
}

const source = sourceWithTags();
const into = join(TEMP, 'kit-cache');

test('TC-creator-own-repo-kit-01 the pinned tag is a version tag of the autopilot source', () => {
  const { source: url, tag } = pinned();
  assert.equal(url, 'https://github.com/Iskandarus/autopilot.git');
  assert.match(tag, /^v\d+(\.\d+)*$/);
  assert.equal(pinned().oldTag, 'v1');
});

test('TC-creator-own-repo-kit-02 a fetch keeps the kit, its manifest and the add-project scripts of the tag and nothing else', () => {
  assert.equal(fetchKit({ source, tag: 'v1', into }), true);
  assert.equal(readFileSync(join(into, 'kit', 'name.txt'), 'utf8'), 'first');
  assert.equal(readFileSync(join(into, 'scripts', 'add-project', 'check.sh'), 'utf8'), 'first');
  assert.equal(existsSync(join(into, 'autopilot-kit.json')), true);
  assert.equal(existsSync(join(into, 'extra')), false);
  assert.equal(existsSync(join(into, 'scripts', 'service')), false);
  assert.equal(existsSync(join(into, '.git')), false);
});

test('TC-creator-own-repo-kit-03 a second fetch of the same tag clones nothing', () => {
  assert.equal(fetchKit({ source, tag: 'v1', into }), false);
});

test('TC-creator-own-repo-kit-04 another tag replaces the folder whole', () => {
  assert.equal(fetchKit({ source, tag: 'v2', into }), true);
  assert.equal(readFileSync(join(into, 'kit', 'name.txt'), 'utf8'), 'second');
});

test('TC-creator-own-repo-kit-05 a tag the source lacks fails with its name and leaves the folder as it was', () => {
  assert.throws(() => fetchKit({ source, tag: 'v9', into }), /cannot fetch the kit tag v9/);
  assert.equal(readFileSync(join(into, 'kit', 'name.txt'), 'utf8'), 'second');
  assert.equal(existsSync(`${into}.partial`), false);
});

test('TC-creator-own-repo-kit-06 the command fetches when it is started through a link to the repository', () => {
  const link = join(TEMP, 'skill-link');
  symlinkSync(fileURLToPath(new URL('../../', import.meta.url)), link, process.platform === 'win32' ? 'junction' : 'dir');
  const target = join(TEMP, 'linked-cache');
  const result = spawnSync(process.execPath, [join(link, 'scripts', 'kit', 'fetch.mjs'), '--source', source, '--tag', 'v1', '--into', target], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim().split('\n')[0], `kit v1 fetched into ${target}`);
  assert.equal(readFileSync(join(target, 'kit', 'name.txt'), 'utf8'), 'first');
});

test('TC-creator-own-repo-kit-07 the command also puts the old tag into old/ beside the pinned one', () => {
  const target = join(TEMP, 'both-cache');
  const result = spawnSync(process.execPath, [fileURLToPath(new URL('./fetch.mjs', import.meta.url)), '--source', source, '--tag', 'v2', '--old-tag', 'v1', '--into', target], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readFileSync(join(target, 'kit', 'name.txt'), 'utf8'), 'second');
  assert.equal(readFileSync(join(target, 'old', 'kit', 'name.txt'), 'utf8'), 'first');
});
