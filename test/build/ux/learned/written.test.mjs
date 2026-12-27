import { projectWithOrigin, removeTempFolders } from '../../../support.mjs';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { recordAt, sha256, shown } from '../../../edit/support.mjs';
import { buildOn, proposeOn } from '../../described-kit/support.mjs';
import { BRANCH, PROFILE_LINE, TEAM, UI, UI_AGENTS, agentPath, agentsWhere, countOf, frontOf, kitSectionOf, linesOf, sectionOf } from '../agents/support.mjs';
import { PROFILE } from '../support.mjs';
import { ANDROID, KEPT_WORDS, KIT_FIRST, LEARNED, RULES, WAYS, WEB_WAY, WRITER, gap, kitWay, lanternPlus, ownWay, passed, stub, universal, uxPathsAt } from './support.mjs';

after(removeTempFolders);

const LABELS = ['Rule', 'Why', 'Bad example', 'How to check'];

let repo;
let body;
let source;

const textOf = (path) => shown(repo, BRANCH, path).toString('utf8');
const team = () => new Map(['design', 'fixer', 'ops', ...UI_AGENTS].map((name) => [agentPath(name), textOf(agentPath(name))]));

before(() => {
  const profile = lanternPlus();
  ({ source } = profile);
  ({ repo } = projectWithOrigin());
  passed(buildOn(repo, UI(profile)));
  ({ body } = passed(proposeOn(repo)).pulls[0]);
});

test('TC-ux-learned-rules-01 the team gets the profile, the page of learned rules and a page for the platform the kit declares no way for', () => {
  const paths = [ANDROID, PROFILE, RULES];

  assert.deepEqual(uxPathsAt(repo, BRANCH), paths);
  const { files } = recordAt(repo, BRANCH);
  for (const path of paths) assert.equal(files[path], sha256(shown(repo, BRANCH, path)), path);
});

test('TC-ux-learned-rules-01 the page of learned rules gives one form and holds no rule', () => {
  const text = textOf(RULES);

  assert.deepEqual(linesOf(text).filter((line) => line.startsWith('#')), ['# Learned UX rules', '## The form of a rule', '## The rules']);
  const form = sectionOf(text, 'The form of a rule');
  assert.deepEqual(LABELS.map((label) => linesOf(form).filter((line) => line.startsWith(`${label}: `)).length), [1, 1, 1, 1]);
  assert.equal(form.split('```').length, 3);
  assert.ok(text.endsWith('\n## The rules\n'), text);
  assert.ok(text.includes(KEPT_WORDS));
});

test('TC-ux-learned-rules-01 the page of a platform says that no way is written down and what one must give', () => {
  const text = textOf(ANDROID);

  assert.equal(countOf(text, stub('android')), 1);
  assert.deepEqual(['What it needs', 'The steps', 'What it shows', 'What it cannot show'].filter((words) => !text.includes(`- ${words}: `)), []);
  assert.ok(text.includes(KEPT_WORDS));
});

test('TC-ux-learned-rules-01 exactly the agents of a UI task read the learned rules, and only the tester the ways', () => {
  const agents = team();

  assert.deepEqual(agentsWhere(agents, (text) => countOf(text, LEARNED) === 1).sort(), [...UI_AGENTS].sort());
  assert.deepEqual(agentsWhere(agents, (text) => text.includes(RULES)).sort(), [...UI_AGENTS].sort());
  assert.deepEqual(agentsWhere(agents, (text) => countOf(text, WAYS) === 1), ['qa-browser']);
  assert.deepEqual(agentsWhere(agents, (text) => text.includes('How each platform is checked')), ['qa-browser']);
  assert.equal(countOf(agents.get(agentPath('web')), PROFILE_LINE), 1);
});

test('TC-ux-learned-rules-01 the team document says who writes a rule, whom a universal one goes to and how each platform is checked', () => {
  const section = sectionOf(textOf(TEAM), 'UI tasks');

  for (const line of [WRITER, universal(source), kitWay('web', WEB_WAY), ownWay('android')]) assert.equal(countOf(section, line), 1, line);
  assert.deepEqual(linesOf(section).filter((line) => line.startsWith('- ')), [kitWay('web', WEB_WAY), ownWay('android')]);
  assert.match(sectionOf(textOf(TEAM), 'The Lead'), /It writes no change itself but [^.]*the learned UX rules and the ways to check a platform, and never starts/);
});

test('the page of learned rules and the team document let the instructions of the installed kit go first', () => {
  const [intro] = textOf(RULES).split('\n## The form of a rule\n');

  assert.ok(linesOf(intro).some((line) => line.startsWith('Only the Lead writes a rule here') && line.endsWith(KIT_FIRST)), intro);
  assert.equal(linesOf(sectionOf(textOf(TEAM), 'UI tasks')).filter((line) => line === KIT_FIRST).length, 1);
});

test('TC-ux-learned-rules-01 the pull request names the platform the kit declares no way for and the new files', () => {
  assert.equal(countOf(kitSectionOf(body), gap('`android`')), 1, body);
  assert.equal(countOf(body, gap('`android`')), 1);
  assert.ok(body.includes('`docs/ux/rules.md`'), body);
});

test('TC-ux-learned-rules-01 no agent gets a tool for it', () => {
  for (const name of ['test-designer', 'reviewer']) assert.ok(frontOf(textOf(agentPath(name))).includes('tools: Read, Grep, Glob, Bash'), name);
});
