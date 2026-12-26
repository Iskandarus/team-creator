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
const TOP = ['level', 'answers', 'found', 'judged', 'settings', 'read'];

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';

function object(value, key) {
  if (value === undefined || value === null) return {};
  return isObject(value) ? value : refuse(key, 'must be an object');
}

function list(value, key, fits, problem) {
  if (value === undefined || value === null) return [];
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

/** The answer of the list of the settings, or null when it was not given or could not tell. */
function settingsOf(value) {
  const { ok, settings, clouds, questions } = object(value, 'settings');
  if (value === undefined || value === null || ok === false) return null;
  return {
    settings: list(settings, 'settings.settings', isText, 'must be the name of a setting'),
    clouds: list(clouds, 'settings.clouds', isObject, 'must be an object'),
    questions: list(questions, 'settings.questions', isDescribed, 'must hold a field, a question and its choices'),
  };
}

/** The answer on the team the project has, or null when it was not given. */
function readOf(value) {
  if (value === undefined || value === null) return null;
  const { mode, kitLock, kits, kitVersion } = object(value, 'read');
  return {
    mode: oneOf(mode, 'read.mode', MODES),
    kitLock: kitLock === undefined || kitLock === null ? null : object(kitLock, 'read.kitLock'),
    kits: list(kits, 'read.kits', isObject, 'must be an object'),
    kitVersion: object(kitVersion, 'read.kitVersion'),
  };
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
