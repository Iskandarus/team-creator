import { describeProfile, lineOf, loopProfile, noSuchSource, shippedProfile } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ProfileError, validProfile } from '../../../setup/kit-check/profile/format.mjs';
import { covers } from '../../../setup/kit-check/profile/state.mjs';
import { removeTempFolders } from '../../support.mjs';

after(removeTempFolders);

const FORM = 'state[0] must be a folder of letters, digits, dots, dashes and underscores, with a slash at its end.';
const OF_THE_TEAM = 'state[0] is a folder the team keeps its files in.';
const ofTheLists = (key) => `state[0] holds a file the profile names under ${key}, which git must hold.`;

const REFUSED = [
  ...['!secrets/', '*/', '#x/', 'a b/', '../x/', '.git/', 'state'].map((folder) => [folder, FORM]),
  ...['.claude/', 'docs/', '.github/'].map((folder) => [folder, OF_THE_TEAM]),
];

function assertRefused(profile, line) {
  const run = describeProfile(profile);

  assert.deepEqual(run, { status: 1, stdout: lineOf({ ok: false, reason: `kit profile: ${line}` }), stderr: '', left: [] });
}

for (const [folder, line] of REFUSED) {
  test(`TC-kit-in-proposal-05 a state folder that git would misread or that hides the files of the team is refused: ${folder}`, () => {
    assertRefused(shippedProfile({ source: noSuchSource(), state: [folder] }), line);
  });
}

test('TC-kit-in-proposal-05 a state folder that holds the task list is refused', () => {
  const profile = shippedProfile({ source: noSuchSource(), state: ['work/'] });
  profile.capabilities.tasks.files = ['work/tasks.md'];

  assertRefused(profile, ofTheLists('tasks'));
});

const KIT = { url: 'https://example.com/kit.git', commit: 'a'.repeat(40) };

/** The line a loop with the state folders `state` and `changes` over its capabilities is refused with, or its folders when it is not. */
function stateOf(state, changes = {}) {
  const loop = loopProfile(KIT, { state });
  try {
    return validProfile({ ...loop, capabilities: { ...loop.capabilities, ...changes } }).state;
  } catch (error) {
    if (!(error instanceof ProfileError)) throw error;
    return error.message.replace('kit profile: ', '');
  }
}

test('what git reads as another line, or as its own folder, is no state folder', () => {
  for (const folder of ['a/b/c/', '/a/', './a/', 'a//', '.GIT/', '.git./', 'a/.git/', 'a\\b/', 'a/\n', 'a/\n!b/', '-a/', '~/', 'a[b]/', 'a?/', '\u0430/', '', 7, null, ['a/']]) assert.equal(stateOf([folder]), FORM, JSON.stringify(folder));
  assert.equal(stateOf('a/'), 'state must be a list.');
  assert.equal(stateOf(['.loop/', '*/']), FORM.replace('[0]', '[1]'));
});

test('a state folder of one name is refused when a folder of the team has that name at any depth, in any case of letters', () => {
  for (const folder of ['workflow/', 'agents/', 'ops/', 'cases/', 'autopilot/', 'ISSUE_TEMPLATE/', 'Docs/', '.Claude/', 'docs/workflow/', 'docs/Ops/', '.claude/agents/', '.github/kit/']) assert.equal(stateOf([folder]), OF_THE_TEAM, folder);
});

test('a state folder is refused when it holds a file of the tasks or of the roadmap, however git comes to ignore it', () => {
  const tasks = (path) => ({ tasks: { files: [path] } });
  const roadmap = (path) => ({ roadmap: { files: [path] } });

  for (const [folder, changes, key] of [
    ['tickets/', tasks('work/tickets/one.md'), 'tasks'],
    ['work/kit/', tasks('Work/Kit/tasks.md'), 'tasks'],
    ['work/', tasks('work/'), 'tasks'],
    ['tickets/', roadmap('tickets/ORDER.md'), 'roadmap'],
  ]) assert.equal(stateOf([folder], changes), ofTheLists(key), folder);
});

test('a state folder covers the folder of a role it hides or lies in, however the folder is written', () => {
  const covered = [['cmd/', 'cmd/'], ['internal/', 'cmd/internal/'], ['CMD/', './cmd/'], ['docs/kit/', 'docs/'], ['docs/kit/', 'Docs//'], ['app/src/', 'app/src/web/']];
  const beside = [['.loop/', 'cmd/'], ['.loop/', './'], ['app/src/', 'web/app/src/'], ['cmdx/', 'cmd/'], ['docs/kit/', 'kit/']];

  for (const [folder, owned] of covered) assert.equal(covers(folder, owned), true, `${folder} ${owned}`);
  for (const [folder, owned] of beside) assert.equal(covers(folder, owned), false, `${folder} ${owned}`);
});

test('a state folder beside the files of the team and of the tasks fits, and one given twice counts once', () => {
  const fits = ['.loop/', 'var/kit/', '.claude/state/', 'docs/kit/', 'kit/tickets/', 'a..b/'];

  assert.deepEqual(stateOf([...fits, '.loop/'], { tasks: { files: ['tickets/one.md', 'tasks.md'] } }), fits);
  assert.deepEqual(stateOf(undefined), []);
});
