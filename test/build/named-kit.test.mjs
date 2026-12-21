import { FORK_NOTES_LINE, NO_DEVICE_LINE, OWNERS_SPELLINGS, TEMPLATE_SEEDS, TEST_CASES, forkKit, hasCreatorFolder, pinnedSeed, runNamedBuild, seedAt, specCopy, statusOf, unfitKit } from '../setup/kit-check/named-kit.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { teamFiles } from '../../build/render/files.mjs';
import { contractRows } from '../setup/kit-check/support.mjs';
import { SpecError } from '../../build/spec/fields.mjs';
import { validSpec } from '../../build/spec/validate.mjs';
import { PINNED_TAG, git, projectWithOrigin, removeTempFolders, specOf, tempFolder } from '../support.mjs';

after(removeTempFolders);

let fork;
const forkOnce = () => (fork ??= forkKit());

const withKit = (kit) => ({ ...specOf('go-cli'), kit });
const written = (repo, path) => readFileSync(join(repo, path));

test('TC-named-kit-build-01 a spec naming a fit fork gets the fork seeds of its tag and keeps the kit in the spec copy', () => {
  const kit = forkOnce();
  const { repo } = projectWithOrigin();
  const named = { source: kit.url, ref: 'v3' };

  const run = runNamedBuild(withKit(named), repo);

  assert.equal(run.status, 0, run.stderr);
  for (const path of TEMPLATE_SEEDS) assert.deepEqual(written(repo, path), seedAt(kit.bare, 'v3', path), path);
  const testCases = written(repo, TEST_CASES).toString('utf8');
  assert.ok(testCases.endsWith(`${FORK_NOTES_LINE}\n`), testCases.slice(-200));
  assert.ok(testCases.split('\n').includes(NO_DEVICE_LINE));
  assert.deepEqual(specCopy(repo).kit, named);
  assert.deepEqual(run.left, []);
});

/** The owner's kit as a stand-in whose only tag `tag` holds the fork's seeds, so a build that fetched its files would write them. */
function ownersStandIn(tag) {
  const kit = forkKit();
  git(['tag', '-d', 'v3'], kit.bare);
  git(['tag', tag, kit.commit], kit.bare);
  return kit;
}

test('TC-named-kit-build-02 a spec with no kit asks the source only for its tags and, the newest being the pin, builds from the pinned kit and fetches no file', () => {
  const standIn = ownersStandIn(PINNED_TAG);
  const { repo } = projectWithOrigin();

  const run = runNamedBuild(specOf('go-cli'), repo, { standIn: standIn.url });

  assert.equal(run.status, 0, run.stderr);
  for (const path of TEMPLATE_SEEDS) assert.equal(written(repo, path).toString('utf8'), pinnedSeed(path), path);
  assert.equal(written(repo, TEST_CASES).toString('utf8'), teamFiles(validSpec(specOf('go-cli'))).get(TEST_CASES));
  assert.equal('kit' in specCopy(repo), false);
  assert.deepEqual(JSON.parse(run.stdout).kit, { source: OWNERS_SPELLINGS[1], tag: PINNED_TAG, commit: standIn.commit });
  assert.deepEqual(run.left, []);
});

test('TC-named-kit-build-03 an unfit kit stops the build before any write and none of its code runs', () => {
  const marker = join(tempFolder('named-kit-marker-'), 'marker');
  const kit = unfitKit(marker);
  const { repo } = projectWithOrigin();

  const run = runNamedBuild(withKit({ source: kit.url, ref: 'v1' }), repo);

  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.equal(run.stdout, '');
  const two = contractRows().map((row) => row.item).filter((item) => ['scripts/autopilot/relay.mjs', 'scripts/autopilot/skill.mjs: step test-take'].includes(item));
  assert.equal(two.length, 2);
  assert.equal(run.stderr, `the kit at v1 of ${kit.url} is not fit to build a team, and nothing was written; it lacks:\n${two.map((item) => `- ${item}\n`).join('')}`);
  assert.equal(existsSync(marker), false);
  assert.equal(statusOf(repo), '');
  assert.equal(hasCreatorFolder(repo), false);
  assert.deepEqual(run.left, []);
});

const MALFORMED = [
  ['no ref', () => ({ source: forkOnce().url }), 'team spec: kit.ref is missing.'],
  ['a password in the source', () => ({ source: 'https://owner:hunter2@example.org/kit.git', ref: 'v3' }), 'team spec: kit.source holds a secret: name its environment variable instead.'],
  ['a ref that is an option', () => ({ source: forkOnce().url, ref: '--upload-pack=x' }), 'team spec: kit.ref is not a tag name.'],
];

for (const [name, kitOf, line] of MALFORMED) {
  test(`TC-named-kit-build-04 a spec kit that is not well formed is refused by its field with nothing written: ${name}`, () => {
    const { repo } = projectWithOrigin();

    const run = runNamedBuild(withKit(kitOf()), repo);

    assert.equal(run.status, 1, run.stdout + run.stderr);
    assert.equal(run.stdout, '');
    assert.equal(run.stderr, `${line}\n`);
    assert.equal(run.stderr.includes('hunter2'), false);
    assert.equal(statusOf(repo), '');
    assert.equal(hasCreatorFolder(repo), false);
    assert.deepEqual(run.left, []);
  });
}

test('a spec naming the owner kit at another tag builds from that tag', () => {
  const standIn = ownersStandIn('v1');
  for (const source of OWNERS_SPELLINGS) {
    const { repo } = projectWithOrigin();

    const run = runNamedBuild(withKit({ source, ref: 'v1' }), repo, { standIn: standIn.url });

    assert.equal(run.status, 0, run.stderr);
    for (const path of TEMPLATE_SEEDS) assert.deepEqual(written(repo, path), seedAt(standIn.bare, 'v1', path), `${source} ${path}`);
    assert.deepEqual(specCopy(repo).kit, { source, ref: 'v1' });
    assert.deepEqual(JSON.parse(run.stdout).kit, { source, tag: 'v1', commit: standIn.commit });
    assert.deepEqual(run.left, []);
  }
});

test('a named kit whose tag cannot be read stops the build before any write, naming the reason', () => {
  const kit = forkOnce();
  const { repo } = projectWithOrigin();

  const run = runNamedBuild(withKit({ source: kit.url, ref: 'v99' }), repo);

  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.equal(run.stdout, '');
  assert.equal(run.stderr, `the kit at v99 of ${kit.url} cannot be read, and nothing was written: the tag v99 does not exist in ${kit.url}\n`);
  assert.equal(statusOf(repo), '');
  assert.equal(hasCreatorFolder(repo), false);
  assert.deepEqual(run.left, []);
});

const refusal = (kit) => {
  try {
    validSpec({ ...specOf('go-cli'), kit });
    return null;
  } catch (error) {
    if (!(error instanceof SpecError)) throw error;
    return error.message;
  }
};

test('the spec kit takes only a git address of its own transport and a tag name', () => {
  const taken = ['https://example.org/kit.git', 'ssh://git@example.org/kit.git', 'git://example.org/kit.git', 'file:///srv/kit.git', 'git@example.org:team/kit.git', OWNERS_SPELLINGS[0]];
  for (const source of taken) assert.equal(refusal({ source, ref: 'v3' }), null, source);
  const notAddress = ['ext::sh -c touch% /tmp/x', '-uhelp', 'fd::0', 'http://example.org/kit.git', '/srv/kit.git', 'https://example.org/my kit.git', 'ssh://user@-oProxyCommand=x/p', 'ssh://-oProxyCommand=x@example.org/p', 'ssh://a@b@-oProxyCommand=x/p', ''];
  for (const source of notAddress) assert.equal(refusal({ source, ref: 'v3' }), 'team spec: kit.source is not a git address: https, ssh, git or file, or user@host:path.', source);
  for (const source of ['https://ghp_token@example.org/kit.git', 'ssh://git:pass@example.org/kit.git', 'https://user@example.org/kit.git', 'https://user:pa/ss@example.org/kit.git', 'https://user@pa@example.org/kit.git', 'ssh://git:pa/ss@example.org/kit.git']) {
    const line = refusal({ source, ref: 'v3' });
    assert.equal(line, 'team spec: kit.source holds a secret: name its environment variable instead.', source);
    assert.equal(line.includes(source), false, source);
  }
  for (const ref of ['v1/../v2', 'v3/', '-v3', 'v 3', '', 3]) assert.equal(refusal({ source: 'https://example.org/kit.git', ref }), 'team spec: kit.ref is not a tag name.', String(ref));
  assert.equal(refusal({ source: 'https://example.org/kit.git', ref: 'v3', commit: 'abc' }), 'team spec: kit must name a ref or a commit, and only one of them.');
  assert.equal(refusal('https://example.org/kit.git'), 'team spec: kit must be an object.');
  assert.equal(validSpec(specOf('go-cli')).kit, null);
});
