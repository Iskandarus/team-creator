import { NO_COMMIT, absentKit, buildOn, loopOf, loopSpec, specOn } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { hasCreatorFolder, statusOf } from '../../setup/kit-check/named-kit.mjs';
import { projectWithOrigin, removeTempFolders, specOf } from '../../support.mjs';
import { NOT_COPIED, SEEDS_LEFT_OUT } from '../../setup/copied-kit/support.mjs';

after(removeTempFolders);

const OTHER_COMMIT = 'b'.repeat(40);
const LOADER = 'scripts/autopilot/config/load.mjs';
const FORM = 'scripts/check-repo-form.mjs';
const MESSAGES = 'scripts/form/check-commit-messages.mjs';
const STEP_START = { run: 'node scripts/autopilot/skill.mjs start', held: 'scripts/autopilot/skill.mjs: step start' };
const TEST_TAKE = { run: 'node scripts/autopilot/skill.mjs test-take <group>', held: 'scripts/autopilot/skill.mjs: step test-take' };
const TOGETHER = 'team spec: kit.profile.capabilities.config and formCheck go together in the default kit: its loader needs the form check, and the form check reads what the loader loads.';
const STATE = 'team spec: kit.profile.state[0] covers a folder of roles.core, whose work would stay out of git.';
const HIDDEN = 'team spec: kit.profile.state[0] hides a file the profile names, which git must hold.';
const notCopied = (key) => `team spec: kit.profile.capabilities.${key} is held by a file kit.profile.install.files does not copy.`;

/** The loop spec on a kit that is not there, its profile changed by `changes`. */
const withProfile = (changes) => () => specOn(absentKit(), changes);
const withKit = (change) => () => {
  const spec = specOn(absentKit());
  return { ...spec, kit: change(spec.kit) };
};
const withOwner = (owner) => () => {
  const spec = specOn(absentKit());
  return { ...spec, owner: { ...spec.owner, ...owner } };
};
const copying = (files) => ({ way: 'copy', files });
/** The loop spec at the tag v3 of a kit that is not there, its profile changed by `changes`. */
const atTag = (changes) => () => {
  const kit = absentKit();
  return loopSpec({ source: kit.url, ref: 'v3', profile: loopOf(kit, { pin: { tag: 'v3' }, ...changes }) });
};
const started = (held) => ({ start: { commands: [{ run: './loop.sh', held }] } });
const checkedBy = (held) => ({ formCheck: { commands: [{ run: `./${held}`, held }] } });
const coreFolders = (folders, changes) => () => {
  const spec = specOn(absentKit(), changes);
  return { ...spec, roles: { ...spec.roles, core: { ...spec.roles.core, folders } } };
};

const MISFITS = [
  ['a ref and a commit', withKit((kit) => ({ ...kit, ref: 'hunter2' })), 'team spec: kit must name a ref or a commit, and only one of them.'],
  ['no ref and no commit', withKit(({ source, profile }) => ({ source, profile })), 'team spec: kit.ref is missing.'],
  ['a commit that is no hash', withKit((kit) => ({ ...kit, commit: 'hunter2' })), 'team spec: kit.commit is not a commit: 40 hex digits.'],
  ['a commit and no profile', withKit(({ source, commit }) => ({ source, commit })), 'team spec: kit.commit needs kit.profile: a kit without one is checked at a tag.'],
  ['a profile without tasks', withKit(({ profile: { capabilities: { tasks, ...capabilities }, ...profile }, ...kit }) => ({ ...kit, profile: { ...profile, capabilities } })), 'kit profile: capabilities.tasks is missing.'],
  ['a profile that is no object', withKit((kit) => ({ ...kit, profile: 'hunter2' })), 'kit profile: the profile must be an object.'],
  ['a profile of another source', withProfile({ source: 'https://example.org/hunter2.git' }), 'team spec: kit.profile.source is not kit.source.'],
  ['a profile at another commit', withProfile({ pin: { commit: OTHER_COMMIT } }), 'team spec: kit.profile.pin is not the ref or the commit of kit.'],
  ['a word past the strict limit of characters', withProfile({ capabilities: { tasks: { files: ['tasks.md'], words: { done: 'hunter2 \u2713' } } } }), 'team spec: kit.profile.capabilities.tasks.words.done holds a character past form.maxCodePoint: write it with keyboard characters, leave it out, or loosen the limit.'],
  ['a state folder of a role', withProfile({ state: ['cmd/'] }), STATE],
  ['a step for a tester that needs a worktree', withProfile({ capabilities: { testers: { commands: [TEST_TAKE] } } }), 'team spec: kit.profile.capabilities.testers names a step that works in the worktree of a task, and the kit has no worktrees.'],
  ['the default loader without the default form check', withProfile({ capabilities: { config: { files: [LOADER] } } }), TOGETHER],
  ['the default form check without the default loader', withProfile({ install: copying(['loop.sh', 'tasks.md', FORM]), capabilities: { formCheck: { commands: [{ run: `node ${FORM}`, held: FORM }] } } }), TOGETHER],
  ['the default steps without the default loader', withProfile({ capabilities: { start: { commands: [STEP_START] } } }), 'team spec: kit.profile.capabilities.start names the steps of the default kit, which read the file of its loader, and config does not name that loader.'],
  ['questions in the bot', withOwner({ channel: 'bot' }), 'team spec: owner.channel is bot, and the kit of the team cannot ask the owner outside the chat: say chat.'],
  ['a merge in the bot', withOwner({ merges: 'The owner merges with hunter2 in the bot' }), 'team spec: owner.merges names a bot, which the kit of the team does not have: say how the owner merges without it, as "The owner merges every pull request, squash only".'],
];

const SETTLED = [
  ['a state folder of one name above a folder of a role', coreFolders(['cmd/internal/'], { state: ['internal/'] }), STATE],
  ['a state folder over the file that starts the kit', withProfile({ state: ['bin/'], install: copying(['tasks.md']), capabilities: started('bin/loop.sh') }), HIDDEN],
  ['a state folder over a seed', withProfile({ state: ['seeds/'], install: { ...copying(['loop.sh', 'tasks.md']), seeds: ['kit/seeds/notes.md'] } }), HIDDEN],
  ['a form check whose file is not copied', withProfile({ install: copying(['loop.sh', 'tasks.md']), capabilities: checkedBy('tools/form.sh') }), notCopied('formCheck')],
];

/** The spec on the default kit's own loader, form check and hooks, named as files alone, and a board of its own, that copies `files` beside the core. */
const defaultParts = (files) => () => {
  const { service, worktrees } = specOf('go-cli');
  const capabilities = {
    config: { files: [LOADER] },
    formCheck: { files: [FORM] },
    commitHooks: { files: ['.githooks/', MESSAGES] },
    board: { files: ['loop.sh'], words: { todo: 'Todo', doing: 'Doing', done: 'Done' } },
  };
  return { ...specOn(absentKit(), { install: copying(['loop.sh', 'tasks.md', ...files]), capabilities }), service, worktrees };
};
const hooksFrom = (commitHooks, files) => withProfile({ install: copying(['loop.sh', 'tasks.md', ...files]), capabilities: { commitHooks } });

const GAPS = [
  ['the default form check named as a file alone', defaultParts([LOADER, '.githooks/', MESSAGES]), notCopied('formCheck')],
  ['the commit message check named as a file alone', defaultParts([LOADER, '.githooks/', FORM]), notCopied('commitHooks')],
  ['the command of a hook', hooksFrom({ commands: [{ run: './tools/message.sh', held: 'tools/message.sh' }] }, ['tools/form.sh']), notCopied('commitHooks')],
  ['a folder of hooks beside one of a longer name', hooksFrom({ files: ['.githooks/'] }, ['.githooks-old/pre-push']), notCopied('commitHooks')],
];

const TAKEN = [
  ['TC-described-kit-14 a form check and hooks in copied folders are taken', defaultParts(['scripts/', '.githooks/'])],
  ['TC-described-kit-14 a folder of hooks is taken when a file inside it is copied', hooksFrom({ files: ['.githooks/'] }, ['.githooks/pre-push'])],
  ['TC-described-kit-03 a character past the strict limit is taken when the spec loosens that limit', () => ({ ...withProfile({ capabilities: { tasks: { files: ['tasks.md'], words: { done: '\u2713' } } } })(), form: { maxCodePoint: 1114111 } })],
  ['TC-described-kit-08 a state folder over a named file is taken when the installer of the kit puts its files in place', atTag({ state: ['bin/'], install: { way: 'command', run: './install.sh v3' }, capabilities: started('bin/loop.sh') })],
  ['TC-described-kit-08 a form check in a copied folder is taken', withProfile({ install: copying(['loop.sh', 'tasks.md', 'tools/']), capabilities: checkedBy('tools/form.sh') })],
];

const unreadable = ({ kit }) => `the kit at ${kit.ref ?? NO_COMMIT} of ${kit.source} cannot be read, and nothing was written: the source ${kit.source} does not exist or cannot be read`;

function assertStops(spec, line) {
  const { repo } = projectWithOrigin();

  const run = buildOn(repo, spec);

  assert.deepEqual([run.status, run.stdout, run.stderr], [1, '', `${line}\n`]);
  assert.equal(run.stderr.includes('hunter2'), false);
  assert.deepEqual([statusOf(repo), hasCreatorFolder(repo), run.left], ['', false, []]);
}

for (const [name, specWith, line] of MISFITS) {
  test(`TC-described-kit-03 a spec that does not fit its kit is refused by the field with nothing fetched or written: ${name}`, () => assertStops(specWith(), line));
}

for (const [name, specWith, line] of SETTLED) {
  test(`TC-described-kit-08 a spec that does not fit its kit is refused by the field with nothing fetched or written: ${name}`, () => assertStops(specWith(), line));
}

for (const [name, specWith, line] of GAPS) {
  test(`TC-described-kit-14 a form check or a hook the kit does not copy is refused by the field with nothing fetched or written: ${name}`, () => assertStops(specWith(), line));
}

for (const [name, specWith] of TAKEN) {
  test(name, () => {
    const spec = specWith();

    assertStops(spec, unreadable(spec));
  });
}

test('an answer the kit has a use for is asked for after what the kit itself holds', () => {
  const kit = absentKit();
  const worktrees = { commands: [{ run: './loop.sh --tree', held: 'loop.sh' }] };

  assertStops(specOn(kit, { capabilities: { worktrees } }), 'team spec: worktrees is missing.');
  assertStops({ ...loopSpec({ source: kit.url, commit: kit.commit, profile: loopOf(kit, { install: copying(['loop.sh', 'tasks.md', LOADER, FORM]), capabilities: { config: { files: [LOADER] }, formCheck: { commands: [{ run: `node ${FORM}`, held: FORM }] } } }) }) }, 'team spec: service is missing.');
});

const WORKTREES = { worktrees: { commands: [{ run: './loop.sh --tree', held: 'loop.sh' }] } };

const NULLS = [
  ['worktrees of a team on the default kit', () => ({ ...specOf('go-cli'), worktrees: null }), 'team spec: the configuration it gives is refused by the kit: autopilot.config.json: worktrees must be an object.'],
  ['worktrees on a described kit that has them', () => ({ ...specOn(absentKit(), { capabilities: WORKTREES }), worktrees: null }), 'team spec: worktrees must be an object.'],
  ['worktrees on a described kit without them', () => ({ ...specOn(absentKit()), worktrees: null }), 'team spec: worktrees must be an object.'],
  ['service on a described kit that asks nothing of it', () => ({ ...specOn(absentKit()), service: null }), 'team spec: service must be an object.'],
];

for (const [name, specWith, line] of NULLS) {
  test(`TC-described-kit-11 a null is no answer left out and is refused by its field: ${name}`, () => assertStops(specWith(), line));
}

test('TC-described-kit-11 an answer left out is missing for the default kit and no fault on a described kit without a use for it', () => {
  const { worktrees, ...without } = specOf('go-cli');
  const spec = specOn(absentKit());

  assertStops(without, 'team spec: worktrees is missing.');
  assertStops(spec, unreadable(spec));
});

for (const [name, changes, line] of NOT_COPIED) {
  test(`TC-copied-kit-setup-05 a copy profile that does not copy what it names is refused before anything is fetched or written: ${name}`, () => assertStops(specOn(absentKit(), changes), line));
}

test('TC-copied-kit-setup-05 the seeds and the starting text of the configuration need not be copied', () => {
  const spec = specOn(absentKit(), SEEDS_LEFT_OUT);

  assertStops(spec, unreadable(spec));
});
