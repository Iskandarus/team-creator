// Reads the file of answers of an interview and refuses one that does not fit, naming the key and never a value.

import { readFileSync } from 'node:fs';
import { secretIn } from '../spec/refuse/secrets.mjs';
import { problemOf } from './answers.mjs';
import { questionsFor } from './questions.mjs';

export class InputError extends Error {}

const refuse = (key, problem) => {
  throw new InputError(`${key} ${problem}`);
};

const LEVELS = ['Client', 'Developer'];
const MODES = ['build', 'edit'];
const LOCK_KINDS = ['default', 'other', 'unusable', 'unreadable'];
const TOP = ['level', 'answers', 'found', 'judged', 'settings', 'read'];

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';

function object(value, key) {
  if (value === undefined || value === null) return {};
  return isObject(value) ? value : refuse(key, 'must be an object');
}

/** The part `key` of the answer `answer` of another command, given as `name`, which its command always prints. */
const partOf = (answer, name, key) => (answer[key] === undefined ? refuse(`${name}.${key}`, 'is missing: give the whole answer of its command') : answer[key]);

function list(value, key, fits, problem) {
  if (!Array.isArray(value)) refuse(key, 'must be a list');
  value.forEach((item, at) => fits(item) || refuse(`${key}[${at}]`, problem));
  return value;
}

function oneOf(value, key, allowed) {
  if (value === undefined) return allowed[0];
  return allowed.includes(value) ? value : refuse(key, `must be one of ${allowed.join(', ')}`);
}

function parsed(file) {
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    refuse('the file of answers', 'cannot be read');
  }
  try {
    return JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return refuse('the file of answers', 'is not JSON');
  }
}

const isDescribed = (item) => isObject(item) && isText(item.field) && isText(item.question) && Array.isArray(item.choices) && item.choices.every(isObject);

/** The answer `value` of another command as an object, or null when it was not given or could not tell. */
const answerOf = (value, key) => (value === undefined || value === null || object(value, key).ok === false ? null : value);

/** The answer of the list of the settings, or null when there is none. */
function settingsOf(value) {
  const answer = answerOf(value, 'settings');
  if (answer === null) return null;
  return {
    settings: list(partOf(answer, 'settings', 'settings'), 'settings.settings', isText, 'must be the name of a setting'),
    clouds: list(partOf(answer, 'settings', 'clouds'), 'settings.clouds', isObject, 'must be an object'),
    questions: list(answer.questions ?? [], 'settings.questions', isDescribed, 'must hold a field, a question and its choices'),
  };
}

function lockOf(value) {
  if (value === null) return null;
  oneOf(partOf(object(value, 'read.kitLock'), 'read.kitLock', 'kind'), 'read.kitLock.kind', LOCK_KINDS);
  return value;
}

/** The answer on the team the project has, or null when there is none. */
function readOf(value) {
  const answer = answerOf(value, 'read');
  if (answer === null) return null;
  const mode = oneOf(partOf(answer, 'read', 'mode'), 'read.mode', MODES);
  if (mode === 'edit') return { mode, kitLock: null, kits: [], kitVersion: object(partOf(answer, 'read', 'kitVersion'), 'read.kitVersion') };
  return { mode, kitLock: lockOf(partOf(answer, 'read', 'kitLock')), kits: list(partOf(answer, 'read', 'kits'), 'read.kits', isObject, 'must be an object'), kitVersion: {} };
}

function values(raw, name, questions) {
  const given = object(raw[name], name);
  for (const [key, value] of Object.entries(given)) {
    const question = questions.find((item) => item.key === key);
    if (question === undefined) refuse(`${name}.${key}`, 'is not the key of a question');
    const problem = problemOf(question.accepts, value);
    if (problem !== undefined) refuse(`${name}.${key}${question.fills.length === 0 ? '' : ` (${question.fills.join(', ')})`}`, problem);
  }
  return given;
}

function judgedOf(raw, questions) {
  const given = object(raw.judged, 'judged');
  for (const [key, value] of Object.entries(given)) {
    if (!questions.some((item) => item.key === key && (item.condition.judge ?? item.skip) !== undefined)) refuse(`judged.${key}`, 'is not the key of a question whose condition is judged');
    if (typeof value !== 'boolean') refuse(`judged.${key}`, 'must be true or false');
  }
  return given;
}

/** Refuses the settings of `kit` when one of them has no question among `questions`, which its own description gives with it. */
function refuseUnasked(kit, questions) {
  const asks = (name) => questions.some(({ key, condition }) => condition.setting === name || key === `otherSettings.${name}`);
  if (kit?.settings.every(asks) === false) refuse('settings.questions', 'lacks the question of a setting that settings.settings names');
}

/** What the file `file` says: the level, the answers, what was found and judged, the settings and the clouds of the kit, the team the project has, and the questions that fit that kit. */
export function readInput(file) {
  const raw = parsed(file);
  if (!isObject(raw)) refuse('the file of answers', 'must hold an object');
  const secret = secretIn({ ...raw, settings: undefined, read: undefined });
  if (secret !== null) refuse(secret.field || 'the file of answers', secret.problem);
  for (const key of Object.keys(raw)) if (!TOP.includes(key)) refuse(key, 'is not a key of the file of answers');
  const kit = settingsOf(raw.settings);
  const project = readOf(raw.read);
  const questions = questionsFor(kit?.questions);
  refuseUnasked(kit, questions);
  return {
    level: oneOf(raw.level, 'level', LEVELS),
    answers: values(raw, 'answers', questions),
    found: values(raw, 'found', questions),
    judged: judgedOf(raw, questions),
    questions,
    hasSettings: kit !== null,
    hasRead: project !== null,
    settings: kit?.settings ?? [],
    clouds: kit?.clouds ?? [],
    mode: project?.mode ?? MODES[0],
    kitLock: project?.kitLock ?? null,
    kits: project?.kits ?? [],
    kitVersion: project?.kitVersion ?? {},
  };
}
