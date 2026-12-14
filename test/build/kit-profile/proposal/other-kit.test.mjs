import { KIT, editLines, loopOn, proposalLines, under } from './support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formCheck } from '../../../../build/form/check.mjs';
import { editCommits, teamCommits } from '../../../../build/render/kit/commits.mjs';
import { validProfile } from '../../../../setup/kit-check/profile/format.mjs';
import { shippedProfile } from '../../../setup/kit-profile/support.mjs';
import { otherKit } from '../own-words/support.mjs';
import { RAW_VARIANTS, VARIANTS, profileWith, profileWithout, teamOn } from '../support.mjs';

const OF_THE_DEFAULT_KIT = ['autopilot kit', 'Telegram', 'relay', 'roadmap', 'board', '.mcp.json', 'docs/ops/', 'add-project', '.autopilot/', 'issue template'];
const REGISTERING = '### Registering the project in the autopilot service';
const ADDED = ['!.claude/agents/', '.loop/'];

const RUNS_ON = `- The team runs on the kit \`${KIT.url}\` at \`${KIT.commit}\`. A static check found in it everything its profile names, and none of its code was run.`;
const NEXT = `- Then the kit, \`${KIT.url}\` at \`${KIT.commit}\`, is installed in the project, and the team takes its first task from its task list.`;
const NO_FORM_CHECK = '- The form rules were not checked by a tool: the kit has no form check, so the author and the reviewer check them by reading.';
const OWN_FORM_CHECK = "- The form rules were not checked by a tool on this branch: the kit's own check, `./kit verify`, runs once the kit is installed.";
const CONFIG = "- The kit's own configuration (`kit.toml`) is not written: whoever installs the kit sets it.";
const asked = (run) => `- The settings do not allow \`${run}\` by themselves: an agent asks before it runs it.`;

const COPY_OF_THE_CREATOR = "- The creator's own copy of the form check on this branch: clean.";
const DEFAULT_LINE = 'node scripts/check-repo-form.mjs';

/** The shipped profile with another source and the lines of `more` beside its form check, all held by the file of that check. */
function forkWith(more = []) {
  const { capabilities } = shippedProfile();
  const commands = [DEFAULT_LINE, ...more].map((run) => ({ run, held: 'scripts/check-repo-form.mjs' }));
  return validProfile(shippedProfile({ source: KIT.url, capabilities: { ...capabilities, formCheck: { commands } } }));
}

const notAllowed = (lines) => under(lines, '### The kit').filter((line) => line.startsWith('- The settings do not allow '));

const messagesOf = (groups) => groups.map(({ message }) => message);
const whyOf = (profile, channel) => under(proposalLines({ spec: RAW_VARIANTS[channel], profile }), '## Why').join('\n');

test('TC-kit-in-proposal-02 the proposal on a loop names its kit and what it leaves out, and nothing of the default kit', () => {
  const profile = loopOn({ state: ['.loop/'] });

  const lines = proposalLines({ spec: RAW_VARIANTS.chat, build: { gitignoreAdded: ADDED }, form: formCheck('.', profile), profile });

  assert.deepEqual(under(lines, '### The kit'), [RUNS_ON, '- The kit has no testers, so `qa-desktop` is not in the team: the cases are proven by the tests the checks run.']);
  assert.deepEqual(under(lines, '### The roles').filter((line) => line.includes('qa-desktop')), []);
  assert.equal(under(lines, '### The roles').length, 3);
  assert.equal(under(lines, '## How verified').at(-1), NO_FORM_CHECK);
  assert.equal(under(lines, '## Next').at(-1), NEXT);
  assert.ok(under(lines, '### Lines added to `.gitignore`')[0].includes("`.loop/` keeps the state of the kit's runs out of git."));
  const texts = [lines.join('\n'), ...messagesOf(teamCommits(ADDED, profile)), ...messagesOf(teamCommits(['.loop/'], profile)), ...messagesOf(editCommits(profile))];
  assert.deepEqual(texts.flatMap((text) => OF_THE_DEFAULT_KIT.filter((name) => text.toLowerCase().includes(name.toLowerCase())).map((name) => `${name}: ${text.split('\n')[0]}`)), []);
});

test('TC-kit-in-proposal-02 the commits on a loop say what it writes', () => {
  const profile = loopOn({ state: ['.loop/'] });

  const messages = messagesOf(teamCommits(['.loop/'], profile));

  assert.equal(messages[0].split('\n')[0], "Ignore the kit's state folder .loop/");
  assert.ok(messages.includes('Add the workflow docs of the team\n\nThe team, its stages and the test case rules, as CLAUDE.md and the\nagents link to them.'));
  assert.ok(messages.some((message) => message.startsWith('Add the pull request template\n')));
});

test('TC-kit-in-proposal-03 the proposal on a kit with parts of its own names its way to ask and its form check', () => {
  assert.ok(whyOf(otherKit(), 'bot').includes('to reach them through the kit (`./kit ask "<question>"`).'));
  assert.ok(whyOf(otherKit(), 'chat').includes('to reach them in the chat.'));
  for (const spec of Object.values(RAW_VARIANTS)) {
    const lines = proposalLines({ spec, profile: otherKit() });

    assert.equal(lines.includes(REGISTERING), false);
    assert.equal(under(lines, '## How verified').at(-1), OWN_FORM_CHECK);
    assert.deepEqual(under(lines, '### The kit'), [RUNS_ON, CONFIG]);
    assert.ok(under(lines, '### The roles').some((line) => line.startsWith('- `qa-desktop` ')));
  }
});

test('TC-kit-in-proposal-03 a form check the settings leave out is named as one an agent asks for', () => {
  const profile = otherKit({ formCheck: { commands: [{ run: 'npx kit verify', held: 'kit' }, { run: './kit verify', held: 'kit' }] } });

  for (const linesOf of [proposalLines, editLines]) assert.deepEqual(under(linesOf({ spec: RAW_VARIANTS.bot, profile }), '### The kit'), [RUNS_ON, asked('npx kit verify'), CONFIG]);
});

test('TC-kit-in-proposal-03 the edit on the same kit has the same form line and does not name the loader of the default kit', () => {
  const lines = editLines({ spec: RAW_VARIANTS.bot, profile: otherKit() });

  assert.equal(under(lines, '## How verified').at(-1), OWN_FORM_CHECK);
  assert.ok(!lines.join('\n').includes("the autopilot kit's own loader"));
});

test("TC-kit-in-proposal-07 the form line on a fork says the creator's own copy was run", () => {
  for (const linesOf of [proposalLines, editLines]) {
    for (const spec of Object.values(RAW_VARIANTS)) {
      const lines = linesOf({ spec, form: 'clean', profile: forkWith() });

      assert.equal(under(lines, '## How verified').at(-1), COPY_OF_THE_CREATOR);
      assert.ok(!lines.join('\n').includes("The kit's form check"));
    }
  }
});

for (const run of ['npx wrap scripts/check-repo-form.mjs', 'bash -c "node scripts/check-repo-form.mjs"', './scripts/check-repo-form.mjs', 'node scripts/check-repo-form.mjs.bak scripts/check-repo-form.mjs']) {
  test(`TC-kit-in-proposal-07 a line of the default form check the settings do not allow is named: ${run}`, () => {
    for (const linesOf of [proposalLines, editLines]) assert.deepEqual(notAllowed(linesOf({ spec: RAW_VARIANTS.bot, profile: forkWith([run]) })), [asked(run)]);
  });
}

for (const run of [DEFAULT_LINE, `${DEFAULT_LINE} --all`]) {
  test(`TC-kit-in-proposal-07 a line of the default form check the settings allow is not named: ${run}`, () => {
    for (const linesOf of [proposalLines, editLines]) assert.deepEqual(notAllowed(linesOf({ spec: RAW_VARIANTS.bot, profile: forkWith([run]) })), []);
  });
}

test('TC-kit-in-proposal-07 another line of the default form check adds nothing to the settings', () => {
  const settingsOn = (profile) => teamOn(VARIANTS.bot, profile).get('.claude/settings.json');

  assert.equal(settingsOn(forkWith(['npx wrap scripts/check-repo-form.mjs', `${DEFAULT_LINE} --all`])), settingsOn(forkWith()));
  assert.ok(JSON.parse(settingsOn(forkWith())).permissions.allow.includes(`Bash(${DEFAULT_LINE} *)`));
});

test('the default form check of a kit its own installer puts in place is named as one an agent asks for', () => {
  const profile = { ...profileWith({}), install: { way: 'command', run: './install.sh', files: [], seeds: [] } };

  assert.ok(under(proposalLines({ spec: RAW_VARIANTS.bot, profile }), '### The kit').includes(asked('node scripts/check-repo-form.mjs')));
});

test('a kit with some parts of the default one is said to have those parts alone', () => {
  const changed = (keys) => proposalLines({ spec: RAW_VARIANTS.bot, profile: profileWithout(keys) })[2];

  assert.ok(changed(['roadmap']).endsWith('the issue and pull request templates and the configuration of the autopilot kit. Nothing of the product is changed.'));
  assert.ok(changed(['config']).endsWith('the issue and pull request templates and the roadmap server of `.mcp.json`. Nothing of the product is changed.'));
  assert.ok(changed(['ownerQuestions']).includes('the workflow docs of `docs/workflow/`, the issue'));
  const subjects = (keys) => messagesOf(teamCommits([], profileWithout(keys))).map((message) => message.split('\n')[0]);
  assert.ok(subjects(['roadmap']).includes('Add the autopilot kit configuration'));
  assert.ok(subjects(['config']).includes('Add the roadmap server'));
});

test('an edit keeps a commit for the files of the kit before', () => {
  const paths = editCommits(loopOn()).flatMap((group) => group.paths);

  assert.deepEqual(paths, editCommits().flatMap((group) => group.paths));
});

test('several testers and several state folders are named together', () => {
  const testers = { ...RAW_VARIANTS.bot.testers, 'qa-web': RAW_VARIANTS.bot.testers['qa-desktop'] };
  const profile = loopOn({ state: ['.loop/', 'var/kit/'] });

  const lines = proposalLines({ spec: { ...RAW_VARIANTS.bot, testers }, profile });

  assert.ok(under(lines, '### The kit')[1].startsWith('- The kit has no testers, so `qa-desktop` and `qa-web` are not in the team: '));
  assert.equal(teamCommits(profile.state, profile)[0].message, "Ignore the kit's state folders\n\nThe kit keeps the state of its runs in .loop/ and var/kit/,\nand git must not hold it.");
});
