// The checklist of an attempt: the lines of the built team against its run's reference, the bar, the cause of every line below same, the stack words its team files hold and what it did to the project's own files.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { keptFindings } from '../../compare/files/kept.mjs';
import { stackFindings, teamFilesOn } from '../../compare/files/stack.mjs';
import { LINE_IDS } from '../../compare/lines/index.mjs';
import { keptOf, readReference, stackWordsOf } from '../../compare/reference.mjs';
import { acceptedList, cell, lineTable, scoreTeam, unresolvedOf } from '../../compare/score.mjs';
import { teamOn } from '../../compare/team.mjs';
import { creatorTexts } from '../../compare/texts.mjs';
import { BRANCH } from '../rebuild/run.mjs';

export const BAR = 95;

/** Why a line is below same: the creator built it so, the facts lack it, the scorer misreads it, or the owner accepted it. */
export const CAUSES = ['creator', 'facts', 'scorer', 'accepted'];

export const passes = (score) => score >= BAR;

const readJson = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null);

/** The causes a run names for its lines in `causes.json`, as `{ <line>: { cause, why } }`; a cause outside CAUSES is refused by its line. */
export function causesOf(folder) {
  const causes = readJson(join(folder, 'causes.json')) ?? {};
  for (const [id, { cause, why } = {}] of Object.entries(causes)) {
    if (!CAUSES.includes(cause) || cause === 'accepted') throw new Error(`causes.json: ${id} has the cause ${cause}, not one of creator, facts, scorer`);
    if (typeof why !== 'string' || why.trim() === '') throw new Error(`causes.json: ${id} says no why`);
  }
  return causes;
}

/** Every line below same with its verdict, note and cause: accepted when the owner accepted it, the run's named cause, or else the creator. */
export function belowSame(lines, accepted = [], causes = {}) {
  return lines.filter(({ verdict }) => verdict !== 'same').map(({ id, line, verdict, note }) => {
    const acceptance = accepted.find((entry) => entry.id === id);
    const named = causes[id];
    const [cause, why] = acceptance ? ['accepted', acceptance.reason] : named ? [named.cause, named.why] : ['creator', ''];
    return { id, line, verdict, note, cause, why };
  });
}

/** The checklist of `team` against `reference`: the scored lines, the lines below same, the stack and kept findings and whether the attempt passes. */
export function checklistOf({ reference, team, files = [], kept = [], words = [], accepted = [], causes = {}, forbidden = [] }) {
  const scored = scoreTeam(reference, team, { forbidden });
  const resolved = unresolvedOf(scored.lines, accepted);
  const below = belowSame(scored.lines, accepted, causes);
  const stack = stackFindings(files, words);
  const pass = passes(scored.score) && stack.length === 0 && kept.length === 0;
  return { reference, scored, resolved, below, stack, kept, accepted, pass };
}

/** The checklist of the team on the copy's `branch` against the run's reference, with the acceptances of its recorded checklist and its named causes. */
export function attemptChecklist(run, repo, { branch = BRANCH, forbidden = [] } = {}) {
  const reference = readReference(join(run.folder, 'reference.json'), LINE_IDS);
  const accepted = readJson(join(run.folder, 'checklist.json'))?.accepted ?? [];
  const kept = keptFindings(repo, { branch, kept: keptOf(reference) });
  const words = [...(run.forbidden ?? []), ...stackWordsOf(reference)];
  return checklistOf({ reference, team: teamOn(repo, branch), files: teamFilesOn(repo, branch), kept, words, accepted, causes: causesOf(run.folder), forbidden });
}

export function checklistJson(checklist, { run, attempt }) {
  const { reference, scored, resolved, below, stack, kept, accepted, pass } = checklist;
  return { run, attempt, reference: reference.source, creatorTexts: creatorTexts(), score: scored.score, bar: BAR, pass, below, stack, kept, unresolved: resolved.unresolved, lines: scored.lines, accepted };
}

const said = (items, none) => (items.length === 0 ? none : items.join('; '));

export function checklistMarkdown(checklist, { run, attempt }) {
  const { scored, resolved, below, stack, kept, accepted, pass } = checklist;
  const { lines, points, score } = scored;
  return [
    `# Checklist: ${run}, attempt ${attempt}`,
    '',
    `Score ${score}: ${points} of ${2 * lines.length} points over ${lines.length} lines (same 2, close 1, missing 0, wrong 0); the bar is ${BAR}: ${pass ? 'pass' : 'fail'}. Stack words: ${said(stack, 'none')}. Kept files: ${said(kept, 'as they were')}. Unresolved: ${resolved.unresolved.length === 0 ? 'none' : resolved.unresolved.join(', ')}.`,
    '',
    '## Below same',
    '',
    ...(below.length === 0 ? ['None.'] : ['| ID | Line | Verdict | Note | Cause |', '|---|---|---|---|---|', ...below.map((line) => `| ${line.id} | ${cell(line.line)} | ${line.verdict} | ${cell(line.note)} | ${line.cause}${line.why ? `: ${cell(line.why)}` : ''} |`)]),
    '',
    '## Every line',
    '',
    ...lineTable(lines),
    '',
    '## Accepted by the owner',
    '',
    ...acceptedList(accepted),
    '',
  ].join('\n');
}
