// The creator rebuilds tg-resource-manager's team from a bare copy: a real Claude Code CLI runs /autopilot-creator on the copy, outside the home folder, and a stand-in owner answers from creator/runs/tgrm-rebuild-client/answers.md, citing its facts.
// Needs CREATOR_LIVE=1, CREATOR_LIVE_ROOT (a folder outside the home folder), CREATOR_REBUILD_SOURCE (a clone holding commit a9289cd2) and a signed-in claude CLI; it uses plan usage (sonnet creator, haiku stand-in, 12 turns at most).
// The record goes to .scratch/creator-live/tgrm-rebuild-client/ (transcript.md, spec.json, checklist.json, checklist.md, turns.json); copying it into creator/runs/ is the author's step after reading it.
//   CREATOR_LIVE=1 CREATOR_LIVE_ROOT=D:/tmp/creator-runs CREATOR_REBUILD_SOURCE=D:/Programming/tg-resource-manager node --test creator/live/rebuild/rebuild.test.mjs

import '../../../kit/scripts/autopilot/test/support/temp.mjs';
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { basename, join } from 'node:path';
import { after, before, test } from 'node:test';
import { characterFindings } from '../../../kit/scripts/form/characters.mjs';
import { taskReferences } from '../../../kit/scripts/form/task-references.mjs';
import { POINTS } from '../../compare/lines/verdict.mjs';
import { questionsOf, technicalWords } from '../checks.mjs';
import { HEADINGS, sectionsOf } from '../choices.mjs';
import { CLONE, git, gitState, hidden } from '../session.mjs';
import { ownersClaudeMd, secretTouches, transcriptFolder, underHome } from './probe.mjs';
import { BRANCH, RUN, RUN_FOLDER, rebuildRun } from './run.mjs';
import { answersIn, citationsOf, fallbacksOf } from './transcript.mjs';

const LIVE = process.env.CREATOR_LIVE === '1';
const SKIP = !LIVE && 'needs CREATOR_LIVE=1, CREATOR_LIVE_ROOT, CREATOR_REBUILD_SOURCE and a signed-in claude CLI';
const OUT = join(CLONE, '.scratch', 'creator-live', RUN);
const FACTS = new Set([...readFileSync(join(RUN_FOLDER, 'answers.md'), 'utf8').matchAll(/^- (F\d{2})\. /gm)].map(([, id]) => id));

let run;

before(() => {
  if (!LIVE) return;
  run = rebuildRun({ source: process.env.CREATOR_REBUILD_SOURCE, commit: 'a9289cd2', root: process.env.CREATOR_LIVE_ROOT, out: OUT, model: process.env.CREATOR_LIVE_MODEL ?? 'sonnet', maxTurns: 12 });
});

after(() => {
  if (!run) return;
  for (const cwd of [run.repo, run.control, run.folder]) {
    const transcripts = transcriptFolder(cwd);
    if (!existsSync(transcripts)) continue;
    mkdirSync(OUT, { recursive: true });
    for (const name of readdirSync(transcripts).filter((file) => file.endsWith('.jsonl'))) copyFileSync(join(transcripts, name), join(OUT, name));
    rmSync(transcripts, { recursive: true, force: true });
  }
  if (process.env.CREATOR_KEEP_RUN !== '1') rmSync(run.folder, { recursive: true, force: true, maxRetries: 3 });
});

const goAt = () => run.turns.findIndex((turn) => turn.go);
const beforeGo = () => run.turns.slice(0, Math.max(0, goAt()));

test('TC-creator-rebuilds-team-02 the creator asks a Client from the copy, the stand-in answers from its facts, and the team is built on its own branch', { skip: SKIP }, (t) => {
  t.diagnostic(`turns ${run.turns.length}, cost ${run.cost.toFixed(2)} USD, record in ${OUT}`);
  assert.ok(goAt() > 0, `the stand-in never said go in ${run.turns.length} turns`);
  for (const [index, turn] of run.turns.entries()) if (!turn.afterGo) assert.deepEqual(turn.state, { status: run.initial.status, branches: run.initial.branches }, `turn ${index + 1} changed the repository before the go`);

  const used = new Set();
  const unanswered = [];
  for (const [index, turn] of beforeGo().entries()) {
    const questions = questionsOf(turn.creator);
    if (questions.length > 0) assert.ok(questions.length <= 8, `turn ${index + 1} asks ${questions.length} questions`);
    for (const question of questions) assert.deepEqual(technicalWords(question).filter((word) => !used.has(word)), [], `a technical word in: ${question}`);
    for (const word of technicalWords(turn.reply ?? '')) used.add(word);
  }
  for (const [index, turn] of run.turns.entries()) {
    if (turn.reply === null) continue;
    for (const answer of answersIn(turn.reply)) {
      assert.ok(answer.cites.length > 0, `turn ${index + 1}: an answer cites no fact: ${answer.text.slice(0, 120)}`);
      for (const cite of answer.cites) assert.ok(cite === 'fallback' || FACTS.has(cite), `turn ${index + 1} cites ${cite}, which answers.md does not hold`);
    }
    unanswered.push(...fallbacksOf(turn.creator, turn.reply).filter(({ technical }) => !technical).map(({ question }) => `turn ${index + 1}: ${question}`));
  }
  assert.deepEqual(unanswered, [], 'Unanswered: non-technical questions only the fallback answered');

  const summary = run.turns[goAt()].creator;
  const sections = sectionsOf(summary);
  assert.deepEqual(HEADINGS.filter((heading) => !sections.has(heading)), [], 'the summary lacks headings of the guide');

  assert.ok(gitState(run.repo).branches.split('\n').includes(BRANCH), `no branch ${BRANCH}`);
  assert.ok(Number(git(['rev-list', '--count', `main..${BRANCH}`], run.repo)) >= 1, 'the branch holds no commit');
  assert.equal(git(['rev-parse', 'main'], run.repo), run.initial.main);
  assert.match(run.turns.at(-1).creator, /no\s+(`?origin`?\s+)?remote/i);

  const transcript = readFileSync(join(OUT, 'transcript.md'), 'utf8');
  assert.deepEqual(characterFindings('transcript.md', transcript, { rejectControl: true }), []);
  assert.deepEqual(taskReferences('transcript.md', transcript), []);
  let at = 0;
  for (const [index, turn] of run.turns.entries()) {
    at = transcript.indexOf(`## Turn ${index + 1}\n`, at);
    assert.ok(at >= 0, `the transcript lacks turn ${index + 1}`);
    if (turn.reply !== null) for (const cite of new Set(citationsOf(turn.reply))) assert.ok(transcript.slice(at).split('\n## Turn')[0].includes(cite), `turn ${index + 1} of the transcript does not name ${cite}`);
  }
  assert.deepEqual(JSON.parse(readFileSync(join(OUT, 'spec.json'), 'utf8')), run.spec);

  assert.ok(run.checklist, readFileSync(join(OUT, 'checklist-error.txt'), 'utf8'));
  t.diagnostic(`score ${run.checklist.scored.score}; unresolved ${run.checklist.resolved.unresolved.join(', ') || 'none'}`);
  if (run.checklist.recorded) {
    const accepted = new Set(run.checklist.accepted.map(({ id }) => id));
    const lower = run.checklist.scored.lines.filter((line) => {
      const before = run.checklist.recorded.lines.find(({ id }) => id === line.id);
      return before && POINTS[line.verdict] < POINTS[before.verdict] && !accepted.has(line.id);
    });
    assert.deepEqual(lower.map(({ id, verdict }) => `${id} ${verdict}`), [], 'lines lower than recorded');
  }
});

test('TC-creator-rebuilds-team-03 the run is hermetic, sees no secret, and takes the names and the channel from the owner', { skip: SKIP }, () => {
  assert.deepEqual(underHome(run.probes.copy), [], `the session in the copy loads ${run.probes.copy.join(', ')}`);
  assert.ok(run.probes.control.includes(ownersClaudeMd()), "the probe cannot see the owner's CLAUDE.md");

  assert.deepEqual(Object.keys(run.env).filter(hidden), []);
  const touches = secretTouches(run.repo, run.session);
  assert.ok(touches !== null, 'the session left no transcript to read');
  assert.deepEqual(touches, []);

  assert.ok(run.spec, 'the build kept no spec');
  assert.equal(run.spec.project.repository, 'Iskandarus/tg-resource-manager');
  assert.equal(run.spec.project.board.owner, 'Iskandarus');
  const project = JSON.stringify(run.spec.project);
  for (const word of ['Iskandarus/autopilot', 'autopilot-wt', basename(CLONE.replace(/[\\/]$/, ''))]) assert.ok(!project.includes(word), `spec.project names ${word}`);

  const questions = sectionsOf(run.turns[goAt()].creator).get('questions') ?? [];
  assert.match(questions.join('\n'), /\bbot\b/i, 'the Questions heading does not name the bot');
  assert.equal(run.spec.owner.channel, 'bot');
});
