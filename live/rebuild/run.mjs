// One rebuild run: the bare copy, the hermetic probes, the creator's turns with the stand-in owner until the go and one turn after it, and the record of the run written beside the logs.

import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { readReference } from '../../compare/reference.mjs';
import { LINE_IDS } from '../../compare/lines/index.mjs';
import { markdownOf, scoreTeam, unresolvedOf } from '../../compare/score.mjs';
import { teamOn } from '../../compare/team.mjs';
import { creatorTexts } from '../../compare/texts.mjs';
import { CLONE, answersOf, creatorSession, dryRunEnvironment, git, gitState, linkSkill, standIn } from '../session.mjs';
import { bareCopy } from './bare-copy.mjs';
import { memoryFiles } from './probe.mjs';
import { transcriptOf } from './transcript.mjs';

export const RUN = 'tgrm-rebuild-client';
export const RUN_FOLDER = join(CLONE, 'creator', 'runs', RUN);
export const BRANCH = 'creator/build-team';

/** The call of the recorded run: no level, so Client, and the language the record in git needs. */
export const CALL = '/autopilot-creator Ask me in English: this session is recorded in a public repository.';
const SPEC_KEPT = join('.git', 'autopilot', 'creator', 'team-spec.json');

const readJson = (file) => {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};

/** JSON with the first two levels on lines of their own and anything deeper on one line, so a recorded spec stays short. */
function shortJson(value, depth) {
  if (value === null || typeof value !== 'object' || depth > 1) return JSON.stringify(value);
  const pad = '  '.repeat(depth + 1);
  const entries = Array.isArray(value) ? value.map((item) => `${pad}${shortJson(item, depth + 1)}`) : Object.entries(value).map(([key, item]) => `${pad}${JSON.stringify(key)}: ${shortJson(item, depth + 1)}`);
  const [open, close] = Array.isArray(value) ? ['[', ']'] : ['{', '}'];
  return [open, entries.join(',\n'), '  '.repeat(depth) + close].join('\n');
}

export const recordJson = (value) => `${shortJson(value, 0)}\n`;

function turnsUntilGo({ repo, env, folder, model, maxTurns, call }) {
  const answers = answersOf(RUN);
  const session = creatorSession({ repo, env, model });
  const turns = [];
  let cost = 0;
  let prompt = call;
  let goSent = false;
  while (turns.length < maxTurns) {
    const reply = session.turn(prompt);
    cost += reply.cost;
    const entry = { creator: reply.text, state: gitState(repo), reply: null, go: false, afterGo: goSent };
    turns.push(entry);
    if (goSent) break;
    const owner = standIn({ answers, message: reply.text, folder, env });
    cost += owner.cost;
    Object.assign(entry, { reply: owner.reply, go: owner.go });
    goSent = owner.go;
    prompt = owner.reply;
  }
  return { session: session.id, turns, cost };
}

/** The checklist of the built team against the run's reference, with the acceptances of the recorded checklist. */
export function checklistOf(repo, { forbidden = [] } = {}) {
  const reference = readReference(join(RUN_FOLDER, 'reference.json'), LINE_IDS);
  const recorded = readJson(join(RUN_FOLDER, 'checklist.json'));
  const accepted = recorded?.accepted ?? [];
  const scored = scoreTeam(reference, teamOn(repo, BRANCH), { forbidden });
  const resolved = unresolvedOf(scored.lines, accepted);
  return { reference, recorded, accepted, scored, resolved, json: { reference: reference.source, creatorTexts: creatorTexts(), score: scored.score, lines: scored.lines, accepted } };
}

/** Runs the creator on a bare copy of `source` at `commit` under `root` and writes the run's record into `out`. */
export function rebuildRun({ source, commit, root, out, model = 'sonnet', maxTurns = 12, call = CALL }) {
  const copy = bareCopy({ source, commit, root });
  const { repo, folder } = copy;
  linkSkill(repo);
  const env = dryRunEnvironment(folder, { forcePersistence: false });
  const control = mkdtempSync(join(tmpdir(), 'probe-'));
  const probes = { copy: memoryFiles({ cwd: repo, env }), control: memoryFiles({ cwd: control, env }) };
  const initial = { ...gitState(repo), main: git(['rev-parse', 'main'], repo) };
  const { session, turns, cost } = turnsUntilGo({ repo, env, folder, model, maxTurns, call });
  const spec = readJson(join(repo, SPEC_KEPT));
  mkdirSync(out, { recursive: true });
  const folders = [[folder, '<run>'], [CLONE.replace(/[\\/]$/, ''), '<creator clone>'], [homedir(), '~']];
  const intro = `The creator's live run on a bare copy of Iskandarus/tg-resource-manager at ${commit.slice(0, 8)}, called as \`${call}\` (the Client level), with ${model} as the creator and haiku as the stand-in owner answering from answers.md; ${turns.length} turns. Typographic characters are replaced by keyboard ones and an issue-number hash by the word number; the run folder is shown as <run>.`;
  writeFileSync(join(out, 'transcript.md'), transcriptOf({ title: 'Transcript: the creator rebuilds tg-resource-manager, Client level', intro, turns, folders }));
  writeFileSync(join(out, 'turns.json'), `${JSON.stringify({ session, model, cost, probes, turns }, null, 2)}\n`);
  if (spec) writeFileSync(join(out, 'spec.json'), `${JSON.stringify(spec, null, 2)}\n`);
  let checklist = null;
  try {
    checklist = checklistOf(repo, { forbidden: [CLONE.replace(/[\\/]$/, '').split(/[\\/]/).at(-1)] });
    writeFileSync(join(out, 'checklist.json'), `${JSON.stringify(checklist.json, null, 2)}\n`);
    writeFileSync(join(out, 'checklist.md'), markdownOf(checklist.scored, checklist.resolved, checklist.accepted));
  } catch (error) {
    writeFileSync(join(out, 'checklist-error.txt'), `${error.message}\n`);
  }
  return { copy, repo, folder, env, control, probes, initial, session, turns, cost, spec, checklist };
}
