#!/usr/bin/env node
// Scores a team the creator built against a reference team, line by line, and exits 1 while a missing or wrong line has no acceptance of the owner.
//   node creator/compare/score.mjs --reference <reference.json> --team <project> --branch <branch> [--checklist <checklist.json>] [--out <folder>] [--forbid <word> ...]

import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LINES, LINE_IDS } from './lines/index.mjs';
import { POINTS } from './lines/verdict.mjs';
import { ReferenceError, readReference } from './reference.mjs';
import { teamOn } from './team.mjs';
import { creatorTexts } from './texts.mjs';

/** round(100 * points / (2 * lines)) over the verdicts. */
export const scoreOf = (verdicts) => (verdicts.length === 0 ? 0 : Math.round((100 * verdicts.reduce((sum, verdict) => sum + POINTS[verdict], 0)) / (2 * verdicts.length)));

/** Every line of the checklist for `team` against `reference`, in order. */
export function scoreTeam(reference, team, { forbidden = [] } = {}) {
  const results = {};
  const lines = LINES.map(({ id, line, evidence, judge }) => {
    const judged = judge(reference, team, results, { forbidden });
    results[id] = judged;
    return { id, line, reference: reference.lines[id], team: judged.team, verdict: judged.verdict, note: judged.note ?? '', evidence: `${team.branch}: ${evidence}` };
  });
  const verdicts = lines.map(({ verdict }) => verdict);
  return { lines, points: verdicts.reduce((sum, verdict) => sum + POINTS[verdict], 0), score: scoreOf(verdicts) };
}

/** The lines left to resolve: missing or wrong ones `accepted` does not name; refuses an acceptance with no reason or date, or for a line now same. */
export function unresolvedOf(lines, accepted = []) {
  const problems = [];
  for (const entry of accepted) {
    const line = lines.find(({ id }) => id === entry.id);
    if (!line) problems.push(`${entry.id} is not a line of the checklist`);
    else if (!entry.reason || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date ?? '')) problems.push(`${entry.id}: an acceptance needs a reason and the owner's date`);
    else if (line.verdict === 'same') problems.push(`${entry.id} is same; its acceptance is stale`);
  }
  const unresolved = lines.filter(({ id, verdict }) => (verdict === 'missing' || verdict === 'wrong') && !accepted.some((entry) => entry.id === id)).map(({ id }) => id);
  return { unresolved, problems };
}

export function textOf({ lines, points, score }, { unresolved, problems }) {
  const out = [];
  for (const line of lines) {
    out.push(`${line.id} ${line.verdict} - ${line.line}`, `  reference: ${line.reference}`, `  team: ${line.team}`, `  evidence: ${line.evidence}`);
    if (line.note) out.push(`  note: ${line.note}`);
  }
  out.push(`score ${score}: ${points} of ${2 * lines.length} points over ${lines.length} lines`);
  out.push(`unresolved: ${unresolved.length === 0 ? 'none' : unresolved.join(', ')}`);
  for (const problem of problems) out.push(`refused: ${problem}`);
  return `${out.join('\n')}\n`;
}

export const cell = (text) => String(text).replace(/\|/g, '\\|');

/** Every line as a row of a Markdown table, with its header. */
export const lineTable = (lines) => ['| ID | Line | Reference | Team | Verdict | Note |', '|---|---|---|---|---|---|', ...lines.map((line) => `| ${line.id} | ${cell(line.line)} | ${cell(line.reference)} | ${cell(line.team)} | ${line.verdict} | ${cell(line.note)} |`)];

export const acceptedList = (accepted) => (accepted.length === 0 ? ['None.'] : accepted.map((entry) => `- ${entry.id}: ${entry.reason} (the owner, ${entry.date})`));

export function markdownOf({ lines, points, score }, { unresolved }, accepted) {
  return [
    '# Checklist: the rebuilt team against the reference',
    '',
    `Score ${score}: ${points} of ${2 * lines.length} points over ${lines.length} lines (same 2, close 1, missing 0, wrong 0). Unresolved: ${unresolved.length === 0 ? 'none' : unresolved.join(', ')}.`,
    '',
    ...lineTable(lines),
    '',
    '## Accepted by the owner',
    '',
    ...acceptedList(accepted),
    '',
  ].join('\n');
}

const options = (args, name) => args.flatMap((arg, index) => (arg === name ? [args[index + 1]] : []));
const option = (args, name) => options(args, name)[0];

function main(args) {
  const [referenceFile, repo, branch] = ['--reference', '--team', '--branch'].map((name) => option(args, name));
  if (!referenceFile || !repo || !branch) {
    console.error('usage: score.mjs --reference <file> --team <project> --branch <branch> [--checklist <file>] [--out <folder>] [--forbid <word>]');
    return 2;
  }
  try {
    const reference = readReference(referenceFile, LINE_IDS);
    const checklistFile = option(args, '--checklist');
    const accepted = checklistFile ? JSON.parse(readFileSync(checklistFile, 'utf8')).accepted ?? [] : [];
    const scored = scoreTeam(reference, teamOn(resolve(repo), branch), { forbidden: options(args, '--forbid') });
    const resolved = unresolvedOf(scored.lines, accepted);
    process.stdout.write(textOf(scored, resolved));
    const out = option(args, '--out');
    if (out) {
      mkdirSync(out, { recursive: true });
      writeFileSync(join(out, 'checklist.json'), `${JSON.stringify({ reference: reference.source, creatorTexts: creatorTexts(), score: scored.score, lines: scored.lines, accepted }, null, 2)}\n`);
      writeFileSync(join(out, 'checklist.md'), markdownOf(scored, resolved, accepted));
    }
    return resolved.unresolved.length === 0 && resolved.problems.length === 0 ? 0 : 1;
  } catch (error) {
    if (!(error instanceof ReferenceError)) throw error;
    console.error(error.message);
    return 1;
  }
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) process.exitCode = main(process.argv.slice(2));
