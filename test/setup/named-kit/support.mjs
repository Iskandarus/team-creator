// The setup of a project whose team names a kit: the spec of the fork, the setup's environment with git kept off the owner's kit, and the checks that the setup wrote nothing.

import { ghCalls, git, setupEnvironment, setupRecord, specOf } from '../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { commonDir } from '../../support.mjs';
import { LOADER, SKILL, TEST_TAKE_LINE, forkKit, namedKitEnvironment, statusOf } from '../kit-check/named-kit.mjs';
import { kitWork, markModules, swap } from '../kit-check/support.mjs';

export const NO_SERVICE = { CSVTIDY_AUTOPILOT_URL: '', CSVTIDY_AUTOPILOT_TOKEN: '' };
export const BRANCH = 'creator/setup-kit';
export const LOCK = 'autopilot-kit.lock.json';
export const STATIC_CHECK_LINE = "The creator's static check passed on the kit";
export const MOVE_TAG_HOOK = pathToFileURL(join(import.meta.dirname, 'hooks', 'move-tag-hook.mjs')).href;
export const BLOCK_UNDO_HOOK = pathToFileURL(join(import.meta.dirname, 'hooks', 'block-undo-hook.mjs')).href;
const FLAG_AFTER_GH_HOOK = pathToFileURL(join(import.meta.dirname, 'hooks', 'flag-after-gh-hook.mjs')).href;
export const DROP_BRANCH_HOOK = pathToFileURL(join(import.meta.dirname, 'hooks', 'drop-branch-hook.mjs')).href;

/** The go-cli spec naming `kit`, the spec of the fork when `kit` is the fork at v3. */
export const specNaming = (kit) => ({ ...specOf('go-cli'), kit });

export const forkSpec = (fork) => specNaming({ source: fork.url, ref: 'v3' });

/** Names `kit` in the spec copy the build kept for `repo`, as an owner's later edit of the spec would. */
export function nameKitInSpecCopy(repo, kit) {
  const file = join(commonDir(repo), 'autopilot', 'creator', 'team-spec.json');
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), kit }));
}

/** The stand-in gh of the setup with git kept off the owner's kit (see namedKitEnvironment) and `extra` beside it; `left()` lists the child's temp folder. */
export function namedSetup(options = {}, extra = {}) {
  const fake = setupEnvironment({}, { ...NO_SERVICE, ...extra });
  const { env, temp } = namedKitEnvironment(fake.env, options);
  return { ...fake, env, left: () => readdirSync(temp) };
}

/** Asserts that the setup of `project` with the stand-in `fake` wrote nothing: one branch, main and origin as they were, no gh call, no record, a clean tree and an empty temp folder. */
export function assertNothingWritten({ repo, origin, main }, fake) {
  assert.deepEqual(git(['branch', '--list', '--format=%(refname:short)'], repo).split('\n'), ['main']);
  assert.equal(git(['rev-parse', 'main'], repo), main);
  assert.equal(git(['--git-dir', origin, 'rev-parse', 'main'], repo), main);
  assert.deepEqual(ghCalls(fake.log), []);
  assert.equal(setupRecord(repo), null);
  assert.equal(statusOf(repo), '');
  assert.deepEqual(fake.left(), []);
}

/** The text of `path` on the setup branch of `repo`. */
export const onBranch = (repo, path) => git(['show', `${BRANCH}:${path}`], repo);

const COMMIT_MSG_HOOK = 'kit/.githooks/commit-msg';

/** The hook `text` with LF line ends and lines that write the marker and fail right after its shebang. */
const markHook = (text, marker) => swap(text.replace(/\r\n/g, '\n'), '#!/bin/sh\n', `#!/bin/sh\nprintf ran > '${marker.replace(/\\/g, '/')}'\nexit 7\n`);

/** Puts `text` into the tree of a fake kit at `path` as an executable file, as git keeps a hook it runs. */
export function writeHook(tree, path, text) {
  tree.write(path, text);
  tree.indexInfo(tree.entries(path).map(({ object }) => `100755 ${object}\t${path}`));
}

/** The nested ignore file a moved commit ships as a kit file when asked, which un-ignores every file under .claude/. */
export const UNIGNORE = '.claude/.gitignore';

/** Changes the tree of a fake kit: the marker in its commit-msg hook when `hook`, UNIGNORE as a kit file holding `!*` when `unignore`, and each path of `files` as a kit file with its text. */
export function markKit(tree, marker, { hook = false, unignore = false, files = {} } = {}) {
  if (hook) writeHook(tree, COMMIT_MSG_HOOK, markHook(tree.read(COMMIT_MSG_HOOK), marker));
  const added = { ...(unignore ? { [UNIGNORE]: '!*\n' } : {}), ...files };
  for (const [path, text] of Object.entries(added)) tree.write(`kit/${path}`, text);
  if (Object.keys(added).length > 0) tree.editManifest((manifest) => ({ ...manifest, files: [...manifest.files, ...Object.keys(added)] }));
}

/** Fetches into the bare of `kit` a commit B with the test-take step deleted and the marker prefix in load.mjs, changed by markKit with `options`, its tags left where they are; answers B. */
export function addMovedCommit(kit, marker, options) {
  const work = kitWork({
    change: (tree) => {
      tree.edit(SKILL, (text) => swap(text, TEST_TAKE_LINE, ''));
      markModules(tree, LOADER, marker);
      markKit(tree, marker, options);
    },
  });
  git(['fetch', '-q', work, '+main:refs/heads/moved'], kit.bare);
  return git(['rev-parse', 'refs/heads/moved'], kit.bare);
}

/** The environment beside the stand-in gh that moves the tag v3 of `kit` to `to` right after fetch number `at` of that tag, in the repository that fetched when `inFetcher`. */
export const moveTagAfterFetch = (kit, to, at = 1, inFetcher = false) => ({ NODE_OPTIONS: `--import=${MOVE_TAG_HOOK}`, MOVE_TAG_BARE: kit.bare, MOVE_TAG_NAME: 'v3', MOVE_TAG_TO: to, MOVE_TAG_AT: String(at), ...(inFetcher ? { MOVE_TAG_IN: 'fetcher' } : {}) });

/** `env` with the hook beside its NODE_OPTIONS that makes every removal of the project path `path` fail, or of every path under it when it ends with a slash, and every git branch -D too when `branch`. */
export const blockingUndo = (env, path, branch = false) => ({ ...env, NODE_OPTIONS: `${env.NODE_OPTIONS ?? ''} --import=${BLOCK_UNDO_HOOK}`.trim(), BLOCK_UNDO_PATH: path, ...(branch ? { BLOCK_UNDO_BRANCH: '1' } : {}) });

/** `env` with the hook beside its NODE_OPTIONS that deletes the setup branch right after the setup first asks whether it exists. */
export const droppingBranch = (env) => ({ ...env, NODE_OPTIONS: `${env.NODE_OPTIONS ?? ''} --import=${DROP_BRANCH_HOOK}`.trim(), DROP_BRANCH_NAME: BRANCH });

/** `env` with the hook beside its NODE_OPTIONS that marks the tracked `path` assume-unchanged and writes `text` there right after the setup's first gh call. */
export const flaggingAfterGh = (env, path, text) => ({ ...env, NODE_OPTIONS: `${env.NODE_OPTIONS ?? ''} --import=${FLAG_AFTER_GH_HOOK}`.trim(), FLAG_AFTER_GH_PATH: path, FLAG_AFTER_GH_TEXT: text });

/** The fork whose commit-msg hook exits 1, so that its install fails at its commit under core.hooksPath=.githooks, its tree then changed by `change`. */
export const failingCommitKit = (change = () => {}) =>
  forkKit((tree) => {
    writeHook(tree, COMMIT_MSG_HOOK, '#!/bin/sh\nexit 1\n');
    change(tree);
  });

/** A hook script that writes the marker. */
export const markerHook = (marker) => `#!/bin/sh\nprintf ran > '${marker.replace(/\\/g, '/')}'\n`;

/** Sets core.hooksPath of `repo` to .githooks, where the kit puts its hooks. */
export const useKitHooks = (repo) => git(['config', 'core.hooksPath', '.githooks'], repo);
