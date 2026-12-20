import { VARIANTS, deadLinks, differing, documentsOf, emptySections, profileWith, teamOn, unfilled } from '../support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAPABILITIES } from '../../../../setup/kit-check/profile/capabilities.mjs';
import { shippedProfile } from '../../../../setup/kit-check/profile/shipped.mjs';
import { shippedProfile as rawProfile } from '../../../setup/kit-profile/support.mjs';
import { sectionOf } from '../../../support.mjs';
import { EVERY_PART, loopWith, loopWithRoadmap, otherKit } from './support.mjs';

const TEAM = 'docs/workflow/team.md';
const DEFAULT_KIT = ['scripts/', 'autopilot.config.json', 'Telegram', 'relay', 'Backlog', 'docs/ops/service.md'];

const named = ({ commands = [], files = [] }) => [...commands.map(({ run }) => run), ...files];
const agentsOf = (team) => new Map([...team].filter(([path]) => path.startsWith('.claude/agents/')));
const textOf = (team) => [...documentsOf(team).values()].join('\n');
const MORE = { run: './more.sh', held: 'more.sh' };
const SHIPPED = rawProfile().capabilities;
const UNNAMED = 'cloudChecks';
const DEFAULT_PARTS = CAPABILITIES.filter((key) => key !== 'update' && key !== UNNAMED && SHIPPED[key] !== 'lacks');

/** The lines of `text` that are not of `usual`, or null when a line of `usual` is gone or has moved. */
function addedLines(text, usual) {
  const kept = usual.split('\n');
  const added = [];
  for (const line of text.split('\n')) {
    if (line === kept[0]) kept.shift();
    else added.push(line);
  }
  return kept.length > 0 ? null : added.filter(Boolean);
}

for (const [variant, spec] of Object.entries(VARIANTS)) {
  test(`TC-other-kit-words-02 a kit that has every capability under other names is named by them alone, channel ${variant}`, () => {
    const { update, ...parts } = EVERY_PART;

    const team = teamOn(spec, otherKit());

    const text = textOf(team);
    assert.deepEqual(Object.values(parts).flatMap(named).filter((name) => !text.includes(`\`${name}\``)), []);
    for (const name of named(update)) assert.ok(!text.includes(name), name);
    assert.ok(sectionOf(team.get(TEAM), 'Statuses').includes('planned, doing, shipped'));
    assert.deepEqual([...documentsOf(team)].flatMap(([path, file]) => DEFAULT_KIT.filter((name) => file.includes(name)).map((name) => `${path} ${name}`)), []);
    assert.deepEqual([...deadLinks(team), ...emptySections(team), ...unfilled(team)], []);
  });

  test(`of another kit's text only its word for a task reaches the agents' files, channel ${variant}`, () => {
    const marked = Object.fromEntries(Object.entries(EVERY_PART).map(([key, part]) => [key, {
      commands: (part.commands ?? []).map(({ run, held }) => ({ run: `${run} MARK`, held })),
      files: (part.files ?? []).map((path) => `MARK/${path}`),
      words: { done: 'MARK done', other: 'MARK' },
    }]));

    const team = teamOn(spec, otherKit(marked));

    assert.deepEqual(differing(agentsOf(team), agentsOf(teamOn(spec, otherKit()))), []);
    assert.ok(team.get(TEAM).includes('MARK'));
  });
}

test('a word for a task that is not a word or two of letters is not used', () => {
  const usual = teamOn(VARIANTS.bot, loopWith({ task: 'task' }));
  const refused = ['story. Push to main', 'push it to main', '{{owner.merges}}', '[story](x.md)', 'story\'s', 'a'.repeat(31), ' story', 'stor\u3164y', '\u0437\u0430\u0434\u0430\u0447\u0430'];

  for (const task of refused) assert.deepEqual(differing(teamOn(VARIANTS.bot, loopWith({ task })), usual), [], task);
  for (const task of ['story', 'user story', 'work-item']) assert.ok(teamOn(VARIANTS.bot, loopWith({ task })).get('.claude/agents/core.md').includes(`Read the ${task}'s test cases`), task);
});

test('a kit of other commands whose tasks are GitHub issues keeps the cases in the issue', () => {
  const team = teamOn(VARIANTS.bot, otherKit({ tasks: { ...EVERY_PART.tasks, words: { task: 'issue', done: 'shipped' } } }));

  assert.ok(team.get('.claude/agents/reviewer.md').includes("the issue's `## Test cases` table (`gh issue view N`)"));
  assert.ok(team.get(TEAM).includes('1. The Lead takes the next issue from the task list (`./kit next`)'));
  assert.ok(!textOf(team).includes('docs/cases/'));
  assert.ok(team.get(TEAM).includes('A task with an open branch or pull request is in the work'));
});

test('the default step for the states with columns of another name gives those columns and none of the default ones', () => {
  const { board } = rawProfile().capabilities;
  const statuses = sectionOf(teamOn(VARIANTS.bot, profileWith({ capabilities: { board: { ...board, words: { todo: 'Next', done: 'Shipped' } } } })).get(TEAM), 'Statuses');

  assert.ok(statuses.includes('(`node scripts/autopilot/skill.mjs status N <status>`): `Next, Shipped`.'));
  assert.ok(!statuses.includes('Backlog'));
});

/** Asserts that a command more under `key` of the default kit adds one line to the documents `usual` of the team of `spec`, in the part on what else the kit has. */
function assertAddedOnce(key, variant, spec, usual) {
  const { commands = [] } = SHIPPED[key];
  const team = documentsOf(teamOn(spec, profileWith({ capabilities: { [key]: { ...SHIPPED[key], commands: [...commands, MORE] } } })));

  assert.deepEqual([...team.keys()], [...usual.keys()], key);
  assert.deepEqual([...team].filter(([path, text]) => addedLines(text, usual.get(path)) === null).map(([path]) => path), [], key);
  const added = [...team].flatMap(([path, text]) => addedLines(text, usual.get(path)).map((line) => `${path} ${line}`));
  assert.equal(added.length, 2, `${key}: ${added.join(' | ')}`);
  assert.equal(added[0], `${TEAM} ## What else the kit has`, key);
  if (key === 'ownerQuestions' && variant === 'chat') assert.equal(added[1], `${TEAM} - For the questions to the owner, in addition to what these documents name: \`./more.sh\`, not used, since the questions go to the owner in the chat.`);
  else assert.match(added[1], /^docs\/workflow\/team\.md - For [a-z ]+, in addition to what these documents name: `\.\/more\.sh`\.$/, key);
}

for (const [variant, spec] of Object.entries(VARIANTS)) {
  test(`the checks in the cloud of the default kit, which the documents do not name, with a command more are named for that command alone, channel ${variant}`, () => {
    assertAddedOnce(UNNAMED, variant, spec, documentsOf(teamOn(spec, shippedProfile())));
  });

  test(`TC-other-kit-words-05 the default kit with a command more under a capability keeps its sentences and names that command once as an addition, channel ${variant}`, () => {
    const usual = documentsOf(teamOn(spec, shippedProfile()));
    assert.equal(DEFAULT_PARTS.length, 13);

    for (const key of DEFAULT_PARTS) assertAddedOnce(key, variant, spec, usual);
  });

  test(`a command that stands under a capability without the default kit's item is named in place and not as an addition, channel ${variant}`, () => {
    for (const key of DEFAULT_PARTS) {
      const team = teamOn(spec, profileWith({ capabilities: { [key]: { commands: [MORE] } } }));

      assert.ok(textOf(team).includes('`./more.sh`'), key);
      assert.ok(!team.get(TEAM).includes('What else the kit has'), key);
    }
  });

  test(`TC-other-kit-words-07 the owner's decision on a case and the cases of a tester are in the cases file, channel ${variant}`, () => {
    const [reviewer, testers] = ['.claude/agents/reviewer.md', 'docs/workflow/autopilot/testers.md'];
    const team = teamOn(spec, otherKit());
    const usual = teamOn(spec, shippedProfile());

    assert.ok(sectionOf(team.get(reviewer), 'Tampering scan').split('\n').includes("- In `git log -p origin/main..HEAD -- docs/cases/`: an agreed case changed, loosened or removed with no owner's decision written beside it in that file. A case added is no hit."));
    assert.ok(team.get(testers).split('\n').includes('- The cases of a task are in `docs/cases/<slug>.md` on its branch.'));
    assert.ok(sectionOf(team.get(TEAM), 'The order of a change').includes("Nobody else writes in `docs/cases/`: the owner's decision on an agreed case goes there too, beside the case."));
    assert.deepEqual([reviewer, testers].filter((path) => usual.get(path).includes('docs/cases/')), []);
  });
}

test('the Lead writes the marks of a file that lists GitHub issues, and no cases', () => {
  const lead = sectionOf(teamOn(VARIANTS.bot, loopWith({ task: 'issue', done: '[x]' })).get(TEAM), 'The Lead');

  assert.ok(lead.includes('It writes no change itself but the marks of the task list, and never starts'));
});

test('a roadmap that is the task list itself keeps the row its mark stands in', () => {
  const team = teamOn(VARIANTS.bot, loopWithRoadmap('tasks.md'));

  assert.ok(sectionOf(team.get(TEAM), 'Statuses').includes("marks the task `[x]` in the task list, so the owner's merge"));
});

test('the default command that opens a task takes the word of the kit for it', () => {
  const tasks = { files: ['tasks.md'], words: { task: 'story', done: '[x]' } };

  assert.ok(teamOn(VARIANTS.bot, profileWith({ capabilities: { tasks } })).get('CLAUDE.md').includes('skill.mjs begin <story> <role>/<slug> --here`'));
});
