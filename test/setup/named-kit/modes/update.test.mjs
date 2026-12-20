import { HOOKS, HOOK_TEXT, PRE_PUSH, giveMode, ownersKit, ownersProject, ownersSetup, runningAt } from './support.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { git, removeTempFolders, tempFolder } from '../../../support.mjs';
import { PINNED_TAG, kitWork } from '../../kit-check/support.mjs';
import { runSetup } from '../../support.mjs';
import { BRANCH } from '../support.mjs';

after(removeTempFolders);

const KIT_COMMAND = 'scripts/autopilot/kit/kit.mjs';
const NEWER = 'v99';
const PLAIN_LINE = 'not executable in git, so a clone on Linux or macOS skips them: .githooks/commit-msg, .githooks/pre-push; before the next commit run in the project\'s root: git add --chmod=+x -- .githooks/commit-msg .githooks/pre-push';

let project;
let env;

/** Tags a commit of the kit `kit` with another pre-push hook as the newer tag. */
function addNewerTag(kit) {
  const work = kitWork({
    change: (tree) => {
      tree.write(`kit/${PRE_PUSH}`, HOOK_TEXT);
      giveMode(tree, '100755', HOOKS);
    },
  });
  git(['fetch', '-q', work, `+main:refs/tags/${NEWER}`], kit.bare);
}

before(async () => {
  const kit = ownersKit();
  project = ownersProject(kit);
  const fake = ownersSetup(kit);
  const result = await runSetup(project.repo, fake.env);
  if (result.status !== 0) throw new Error(result.stderr);
  git(['merge', '-q', '--ff-only', BRANCH], project.repo);
  git(['push', '-q', 'origin', 'main'], project.repo);
  addNewerTag(kit);
  env = fake.env;
});

/** A clone of the project with the kit on main, core.fileMode false. */
function cloneOfProject() {
  const repo = join(tempFolder('kit-modes-clone-'), 'project');
  git(['clone', '-q', '-c', 'core.autocrlf=false', project.origin, repo], project.repo);
  for (const [key, value] of [['user.name', 'Test Owner'], ['user.email', 'owner@example.com'], ['core.fileMode', 'false']]) git(['config', key, value], repo);
  return repo;
}

const update = (repo, tag) => spawnSync(process.execPath, [KIT_COMMAND, 'update', '--ref', tag], { cwd: repo, env: { ...env, AUTOPILOT_RESOURCES_DIR: tempFolder('kit-modes-machine-') }, encoding: 'utf8' });

test("TC-hooks-executable-02 (a) the kit's own update at the same tag takes the modes of the kit commit without a word", () => {
  const run = update(cloneOfProject(), PINNED_TAG);

  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stdout.split('\n')[0], `already at ${PINNED_TAG}`);
  assert.equal(run.stderr, '');
});

test("TC-hooks-executable-02 (b) the kit's own update at the same tag takes hooks at 100644 too and names them", () => {
  const repo = cloneOfProject();
  git(['update-index', '--chmod=-x', '--', ...HOOKS], repo);
  git(['commit', '-q', '-m', 'Drop the modes'], repo);

  const run = update(repo, PINNED_TAG);

  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stderr, `${PLAIN_LINE}\n`);
});

test("TC-hooks-executable-02 (c) the kit's own update to a tag with another hook keeps both hooks at 100755", () => {
  const repo = cloneOfProject();

  const run = update(repo, NEWER);

  assert.equal(run.status, 0, run.stderr);
  git(['add', '-A'], repo);
  assert.equal(git(['show', `:${PRE_PUSH}`], repo), HOOK_TEXT.trim());
  assert.deepEqual(runningAt(repo, git(['write-tree'], repo)), HOOKS);
});
