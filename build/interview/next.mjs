#!/usr/bin/env node
// Works out the next question of the interview from the answers so far, and what is still missing; it calls no git, no gh and no kit, whose answers it is given.
//   node build/interview/next.mjs --answers <file>
// Prints one line of JSON, `{ok, complete, next, missing, judge}` (exit 0) or `{ok, reason}` (exit 1).

import { existsSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isEnough, isGiven } from './answers.mjs';
import { JUDGE, holds, isAsked } from './conditions.mjs';
import { InputError, readInput } from './input.mjs';
import { FIELDS_ON } from './questions.mjs';

export const USAGE = 'usage: node build/interview/next.mjs --answers <file>';

const WITHOUT_READ = { key: 'read', condition: 'What `edit/read.mjs` answers on the project is not in the file: run it and give its answer as `read`.' };
const WITHOUT_SETTINGS = { key: 'settings', condition: 'What `setup/kit-check/settings/list.mjs` answers on the kit at hand is not in the file: run it and give its answer as `settings`.' };

/** The answers of other commands `input` waits for: on the project, and on the kit when a team is built. */
const waitingFor = ({ hasRead, hasSettings, mode }) => [...(hasRead ? [] : [WITHOUT_READ]), ...(hasSettings || mode === 'edit' ? [] : [WITHOUT_SETTINGS])];

/** What is known on each question: the owner's answer, or what was found where the owner does not confirm it. */
const knownOf = ({ questions, answers, found }) => Object.fromEntries(questions.map(({ key, confirm }) => [key, isGiven(answers[key]) || confirm === true ? answers[key] : found[key]]));

/** The question as it is asked: with the fields it fills for this project, and what was found on it. */
function asked({ condition, accepts, enough, ...question }, state) {
  const fills = question.fills.filter((field) => holds(FIELDS_ON[field.split('.')[0]] ?? {}, state));
  const found = state.found[question.key];
  return { ...question, fills, ...(isGiven(found) ? { found } : {}) };
}

/** What is still missing of the interview `input`, in the order of asking, and the next question. */
export function nextQuestion(input) {
  const missing = [];
  const judge = waitingFor(input);
  const known = knownOf(input);
  for (const question of input.questions) {
    const state = { ...input, known, isSettled: missing.length === 0 && judge.length === 0 };
    if (isEnough(question.enough, known[question.key])) continue;
    const verdict = isAsked(question, state);
    if (verdict === JUDGE) judge.push({ key: question.key, condition: question.condition.judge });
    else if (verdict) missing.push(question);
  }
  return {
    ok: true,
    complete: missing.length === 0 && judge.length === 0,
    next: missing.length === 0 ? null : asked(missing[0], { ...input, known }),
    missing: missing.map(({ key }) => key),
    judge,
  };
}

function answerOn(file) {
  try {
    return nextQuestion(readInput(file));
  } catch (error) {
    if (error instanceof InputError) return { ok: false, reason: error.message };
    throw error;
  }
}

if (existsSync(process.argv[1] ?? '') && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const [flag, file, ...rest] = process.argv.slice(2);
  if (flag !== '--answers' || file === undefined || rest.length > 0) {
    process.stderr.write(`${USAGE}\n`);
    process.exitCode = 2;
  } else {
    const answer = answerOn(file);
    process.stdout.write(`${JSON.stringify(answer)}\n`);
    process.exitCode = answer.ok ? 0 : 1;
  }
}
