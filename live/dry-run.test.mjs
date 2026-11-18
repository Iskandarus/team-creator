// The creator's dry runs: a real Claude Code CLI runs /autopilot-creator in a throwaway repository with no remote, a gh that fails every call and no AUTOPILOT_* variable, and a stand-in owner answers from creator/runs/<run>/answers.md.
// Needs CREATOR_LIVE=1 and a signed-in claude CLI; CREATOR_LIVE_MODEL picks the creator's model (sonnet by default). Each run costs plan usage; its turns and cost go to .scratch/creator-live/.
// The CLI loads the project's settings only and no MCP server, so the owner's skills, plugins and servers stay out of the run; a throwaway repository under the home folder (as %TEMP% is on Windows) still loads the owner's ~/.claude/CLAUDE.md through its parent folders.
// The checks read English words (checks.mjs, choices.mjs): they do not prove that a question put in other words is absent, that a reason is true or that the team fits the project.
//   CREATOR_LIVE=1 node --test creator/live/dry-run.test.mjs

import { TEMP } from '../../kit/scripts/autopilot/test/support/temp.mjs';
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { STACK_AND_REPOSITORY, TESTING, asksCodeLanguage, asksWhatOrForWhom, questionsOf, technicalWords } from './checks.mjs';
import { CSVTIDY_DEFERRED, deferredTopics, statesChoice, summaryGaps } from './choices.mjs';
import { CSVTIDY, EDITED, mergeEditedTeam, shownAt } from './edited-team.mjs';
import { CLONE, answersOf, creatorSession, dryRunEnvironment, git, gitState, standIn, throwawayRepo } from './session.mjs';

const LIVE = process.env.CREATOR_LIVE === '1';
const SKIP = !LIVE && 'needs CREATOR_LIVE=1 and a signed-in claude CLI';
const MODEL = process.env.CREATOR_LIVE_MODEL ?? 'sonnet';
const MAX_TURNS = 12;
const LOGS = join(CLONE, '.scratch', 'creator-live');
const cwds = [];

after(() => {
  for (const cwd of cwds) {
    const transcripts = join(homedir(), '.claude', 'projects', cwd.replace(/[^A-Za-z0-9]/g, '-'));
    if (!existsSync(transcripts)) continue;
    for (const name of readdirSync(transcripts).filter((file) => file.endsWith('.jsonl'))) copyFileSync(join(transcripts, name), join(LOGS, name));
    rmSync(transcripts, { recursive: true, force: true });
  }
});

function dryRun({ run, files, call, untilGo = false, prepare = () => {} }) {
  const folder = mkdtempSync(join(TEMP, `dry-${run}-`));
  const repo = throwawayRepo(folder, files);
  prepare(repo, folder);
  cwds.push(repo, folder);
  const env = dryRunEnvironment(folder);
  const initial = gitState(repo);
  const answers = answersOf(run);
  const session = creatorSession({ repo, env, model: MODEL });
  const turns = [];
  let cost = 0;
  let prompt = call;
  let goSent = false;
  while (turns.length < MAX_TURNS) {
    const reply = session.turn(prompt);
    cost += reply.cost;
    const entry = { creator: reply.text, state: gitState(repo), reply: null, go: false, afterGo: goSent };
    turns.push(entry);
    if (goSent) break;
    const owner = standIn({ answers, message: reply.text, folder, env });
    cost += owner.cost;
    Object.assign(entry, { reply: owner.reply, go: owner.go });
    goSent = owner.go;
    if (goSent && untilGo) break;
    prompt = owner.reply;
  }
  mkdirSync(LOGS, { recursive: true });
  writeFileSync(join(LOGS, `${run}.json`), `${JSON.stringify({ run, model: MODEL, session: session.id, cost, turns }, null, 2)}\n`);
  return { repo, initial, turns, cost };
}

const beforeGo = (turns) => turns.slice(0, Math.max(0, turns.findIndex((turn) => turn.go)));

function assertNothingChangedBeforeGo(turns, initial) {
  for (const [index, turn] of turns.entries()) if (!turn.afterGo) assert.deepEqual(turn.state, initial, `turn ${index + 1} changed the repository before the go`);
}

function assertTeamOnOneNewBranch(repo, initial) {
  assert.deepEqual(gitState(repo).branches.split('\n').sort(), [...initial.branches.split('\n'), 'creator/build-team'].sort());
  assert.ok(Number(git(['rev-list', '--count', 'main..creator/build-team'], repo)) >= 1, 'the new branch holds no commit');
  const roles = Object.keys(JSON.parse(git(['show', 'creator/build-team:autopilot.config.json'], repo)).roles);
  const agents = git(['ls-tree', '--name-only', 'creator/build-team', '.claude/agents/'], repo).split('\n');
  const testers = agents.map((path) => path.split('/').pop().replace(/\.md$/, '')).filter((name) => name.startsWith('qa-'));
  return { roles, testers };
}

test('TC-autopilot-creator-01 asks a Client in plain words, sums up before the go and builds after it', { skip: SKIP }, (t) => {
  const readme = '# Book club\n\nA web page where the 12 members of my book club propose books and vote on the next one each month.\n';
  const { repo, initial, turns, cost } = dryRun({ run: 'book-club-client', files: { 'README.md': readme }, call: '/autopilot-creator' });
  t.diagnostic(`turns ${turns.length}, cost ${cost.toFixed(2)} USD`);

  const goAt = turns.findIndex((turn) => turn.go);
  assert.ok(goAt > 0, 'the stand-in owner never said go');
  const rounds = beforeGo(turns).map((turn) => questionsOf(turn.creator)).filter((questions) => questions.length > 0);
  assert.ok(rounds.length >= 2, `${rounds.length} round(s) of questions`);
  for (const questions of rounds) assert.ok(questions.length >= 1 && questions.length <= 8, `a round of ${questions.length} questions`);

  const used = new Set();
  for (const turn of beforeGo(turns)) {
    for (const question of questionsOf(turn.creator)) {
      assert.ok(!asksWhatOrForWhom(question), `asks what it does or for whom: ${question}`);
      assert.deepEqual(technicalWords(question).filter((word) => !used.has(word)), [], `a technical word in: ${question}`);
    }
    for (const word of technicalWords(turn.reply ?? '')) used.add(word);
  }

  assertNothingChangedBeforeGo(turns, initial);
  const { roles, testers } = assertTeamOnOneNewBranch(repo, initial);
  assert.deepEqual(summaryGaps(turns[goAt].creator, roles, testers), []);
});

test('TC-autopilot-creator-02 (a) asks a Developer about the stack and the tests of the Go code it reads', { skip: SKIP }, (t) => {
  const files = {
    'go.mod': 'module example.com/csvtidy\n\ngo 1.22\n',
    'main.go': 'package main\n\nimport (\n\t"encoding/csv"\n\t"os"\n)\n\nfunc main() {\n\tr := csv.NewReader(os.Stdin)\n\tw := csv.NewWriter(os.Stdout)\n\trows, err := r.ReadAll()\n\tif err != nil {\n\t\tos.Exit(1)\n\t}\n\t_ = w.WriteAll(rows)\n}\n',
    'main_test.go': 'package main\n\nimport "testing"\n\nfunc TestNothingYet(t *testing.T) {}\n',
    'README.md': '# csvtidy\n\nCleans CSV files: trims cells, fixes quoting and line ends.\n',
  };
  const { repo, initial, turns, cost } = dryRun({ run: 'csvtidy-developer', files, call: '/autopilot-creator Developer' });
  t.diagnostic(`turns ${turns.length}, cost ${cost.toFixed(2)} USD`);

  const questions = beforeGo(turns).flatMap((turn) => questionsOf(turn.creator));
  assert.ok(questions.some((question) => STACK_AND_REPOSITORY.test(question)), 'no question of Stack and repository');
  assert.ok(questions.some((question) => TESTING.test(question)), 'no question of Testing');
  for (const question of questions) assert.ok(!asksCodeLanguage(question), `asks the language or framework of the code: ${question}`);
  const deferred = beforeGo(turns).flatMap((turn, index) => deferredTopics(turn.creator, turn.reply ?? '', CSVTIDY_DEFERRED).map(({ topic, pattern }) => ({ topic, pattern, next: turns[index + 1] })));
  assert.ok(deferred.length > 0, 'the stand-in never left a topic of its answers to the creator');
  for (const { topic, pattern, next } of deferred) assert.ok(next && statesChoice(next.creator, pattern), `no stated choice with its reason on ${topic} after "decide yourself"`);

  assertNothingChangedBeforeGo(turns, initial);
  assertTeamOnOneNewBranch(repo, initial);
});

test('TC-autopilot-creator-02 (b) asks for the language first on an empty repository and writes nothing before the go', { skip: SKIP }, (t) => {
  const { initial, turns, cost } = dryRun({ run: 'empty-repo', files: {}, call: '/autopilot-creator', untilGo: true });
  t.diagnostic(`turns ${turns.length}, cost ${cost.toFixed(2)} USD`);

  const first = questionsOf(turns[0].creator);
  assert.ok(first.length >= 1, 'the first message asks nothing');
  assert.match(first[0], /language/i);
  assert.ok(!asksCodeLanguage(first[0]), `asks the language of the code: ${first[0]}`);
  assert.ok(turns.some((turn) => turn.go), `the stand-in never said go in ${MAX_TURNS} turns`);
  assertNothingChangedBeforeGo(turns, initial);
});

const GOALS = /\b(?:goals?|next|new|features?|users?|priorit(?:y|ies)|must work|formats?|input)\b/i;
const STACK = /\b(?:stack|web\/|page|front[- ]end|html|javascript|css|browsers?|tooling|dependenc(?:y|ies)|libraries|build)\b/i;
const RULES = /\b(?:rules?|conventions?|releases?|tags?|never|always|claude\.md)\b/i;
const ASKS_ROLES = /\b(?:which|what) (?:roles|agents)\b|\broles? (?:exist|are there)\b/i;

test('TC-creator-edit-mode-06 reads the team it built, asks one round on the goals, the stack and the rules, and proposes the edit keeping the project edits', { skip: SKIP }, (t) => {
  let main;
  const prepare = (repo, folder) => {
    mergeEditedTeam(repo, folder);
    main = git(['rev-parse', 'main'], repo);
  };
  const { repo, initial, turns, cost } = dryRun({ run: 'csvtidy-edit', files: CSVTIDY, call: '/autopilot-creator Developer', prepare });
  t.diagnostic(`turns ${turns.length}, cost ${cost.toFixed(2)} USD`);

  const first = turns[0].creator;
  assert.match(first, /\bcore\b/);
  assert.match(first, /\bdocs\b/);
  const asked = questionsOf(first);
  assert.ok(asked.length >= 1 && asked.length <= 8, `a first round of ${asked.length} questions`);
  for (const [topic, pattern] of [['the goals', GOALS], ['the stack', STACK], ['the rules', RULES]]) assert.ok(asked.some((question) => pattern.test(question)), `no question on ${topic}`);
  for (const question of asked) {
    assert.ok(!ASKS_ROLES.test(question), `asks which roles exist: ${question}`);
    assert.ok(!asksCodeLanguage(question), `asks the language of the code: ${question}`);
  }

  const goAt = turns.findIndex((turn) => turn.go);
  assert.ok(goAt >= 0, 'the stand-in owner never said go');
  for (const path of EDITED) assert.ok(turns[goAt].creator.includes(path), `the summary does not name ${path} as kept`);
  assertNothingChangedBeforeGo(turns, initial);
  assert.ok(gitState(repo).branches.split('\n').includes('creator/edit-team'), 'no branch creator/edit-team');
  assert.equal(git(['rev-parse', 'main'], repo), main);
  for (const path of EDITED) assert.deepEqual(shownAt(repo, 'creator/edit-team', path), shownAt(repo, 'main', path), `${path} changed on the branch`);
  assert.match(turns.at(-1).creator, /no\s+(`?origin`?\s+)?remote/i);
});
