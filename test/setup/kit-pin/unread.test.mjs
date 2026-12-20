import { git, projectWithOrigin, removeTempFolders } from '../../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { forkKit, hasCreatorFolder, mergedNamedProject, runNamedBuild, statusOf } from '../kit-check/named-kit.mjs';
import { answerOf, runCheck } from '../kit-check/support.mjs';
import { assertNothingWritten, forkSpec, namedSetup } from '../named-kit/support.mjs';
import { runSetup } from '../support.mjs';

after(removeTempFolders);

let kit;
let merged;
before(() => {
  kit = forkKit();
  merged = mergedNamedProject(forkSpec(kit));
  dropTree(kit);
});

/** Removes the tree of the tagged commit of `kit` from its bare, so that its tag is listed and a fetch of it fails. */
function dropTree({ bare, commit }) {
  const tree = git(['rev-parse', `${commit}^{tree}`], bare);
  const packs = join(bare, 'objects', 'pack');
  const held = readdirSync(packs).filter((name) => name.endsWith('.pack')).map((name) => readFileSync(join(packs, name)));
  rmSync(packs, { recursive: true, force: true });
  for (const pack of held) execFileSync('git', ['unpack-objects', '-q'], { cwd: bare, input: pack, maxBuffer: 1 << 28 });
  rmSync(join(bare, 'objects', tree.slice(0, 2), tree.slice(2)), { force: true });
}

const UNREAD = /cannot be read, and nothing was written: \S/;
const UNFIT = 'is not fit to build a team';

function assertUnread({ status, stdout, stderr }) {
  assert.equal(status, 1, stdout + stderr);
  assert.match(stderr, UNREAD);
  assert.ok(stderr.includes(`the kit at v3 of ${kit.url} `), stderr);
  assert.equal((stdout + stderr).includes(UNFIT), false, stdout + stderr);
}

test('TC-kit-pin-v14-05 the check of a source whose fetch fails answers the reason and no missing item', () => {
  const run = runCheck(['--from', kit.url, '--ref', 'v3']);

  assert.equal(run.status, 1, run.stdout + run.stderr);
  const { reason, ...answer } = answerOf(run);
  assert.deepEqual(answer, { ok: false, source: kit.url, ref: 'v3' });
  assert.match(reason, /^git fetch failed: /);
  assert.deepEqual(run.left, []);
});

test('TC-kit-pin-v14-05 the build on a source whose fetch fails says it cannot be read and writes nothing', () => {
  const { repo, main } = projectWithOrigin();

  const run = runNamedBuild(forkSpec(kit), repo);

  assertUnread(run);
  assert.deepEqual(run.left, []);
  assert.equal(hasCreatorFolder(repo), false);
  assert.equal(git(['rev-parse', 'main'], repo), main);
  assert.equal(git(['branch', '--list', '--format=%(refname:short)'], repo), 'main');
  assert.equal(statusOf(repo), '');
});

test('TC-kit-pin-v14-05 the setup on a source whose fetch fails says it cannot be read and makes no branch', async () => {
  const project = { ...merged, main: git(['rev-parse', 'main'], merged.repo) };
  const fake = namedSetup();

  const run = await runSetup(project.repo, fake.env);

  assertUnread(run);
  assertNothingWritten(project, fake);
});
