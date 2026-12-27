// Reads a kit profile, the description of a kit by what it has and lacks (references/kit-contract.md), and refuses one that does not fit with a line that names the field and never a value.

import { readFileSync } from 'node:fs';
import { commitHash, gitAddress, tagName } from '../../../build/spec/kit/address.mjs';
import { CAPABILITIES, CORE, FIELDS, LACKS, OWN_FIELDS, UX_RULES, isIssue } from './capabilities.mjs';
import { configFile } from './config-file.mjs';
import { holdsUnsafe, isLine, namesItem, readItem, textProblem } from './items.mjs';
import { refuseTeamPlaces } from './project/files.mjs';
import { atProjectPaths, intoOf } from './project/into.mjs';
import { marksOf } from './project/marks.mjs';
import { stateProblem } from './state.mjs';
import { uxRulesOf } from './ux/rules.mjs';
import { refuseNoPlace } from './ux/settings.mjs';

const WAYS = ['manifest', 'copy', 'command'];
export const PLAIN_NAME = /^[A-Za-z][A-Za-z0-9_-]{0,29}$/;
const VERSION_APART = /[\s"'=@]+/;

export class ProfileError extends Error {
  constructor(field, problem) {
    super(`kit profile: ${field} ${problem}.`);
    Object.assign(this, { field, problem });
  }
}

export const refuse = (field, problem) => {
  throw new ProfileError(field, problem);
};

export const at = (field, key) => (field ? `${field}.${key}` : key);

function plainNames(value, field) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) refuse(field || 'the profile', 'must be an object');
  if (!Object.keys(value).every((key) => PLAIN_NAME.test(key))) refuse(field || 'the profile', 'holds a field whose name is not a plain word');
  return Object.keys(value);
}

export function object(value, field, required, optional = []) {
  const unknown = plainNames(value, field).find((key) => !required.includes(key) && !optional.includes(key));
  if (unknown !== undefined) refuse(at(field, unknown), 'is not a field');
  const absent = required.find((key) => !Object.hasOwn(value, key));
  if (absent !== undefined) refuse(at(field, absent), 'is missing');
  return value;
}

export function list(value, field, each) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) refuse(field, 'must be a list');
  return value.map((entry, index) => each(entry, `${field}[${index}]`));
}

export function line(value, field, longest) {
  if (!isLine(value, longest)) refuse(field, textProblem(longest));
  return value;
}

export function item(value, field) {
  const read = readItem(value);
  if (read.problem) refuse(field, read.problem);
  return read;
}

function command(value, field) {
  const run = line(value.run, `${field}.run`);
  const held = item(value.held, `${field}.held`);
  if (!namesItem(run, held)) refuse(`${field}.run`, 'does not hold the name in its held');
  return { run, held };
}

const teamCommand = (value, field) => command(object(value, field, ...FIELDS.command), field);

function beyond(value, field) {
  object(value, field, ...FIELDS.beyond);
  return { name: line(value.name, `${field}.name`), sentence: line(value.sentence, `${field}.sentence`), ...command(value, field) };
}

function source(value) {
  if (typeof value === 'string' && holdsUnsafe(value)) return gitAddress(null, 'source', refuse);
  return gitAddress(value, 'source', refuse);
}

function pin(value) {
  object(value, 'pin', [], ['tag', 'commit']);
  if (Object.keys(value).length !== 1) refuse('pin', 'must name a tag or a commit, and only one of them');
  if (Object.hasOwn(value, 'tag')) return { tag: tagName(value.tag, 'pin.tag', refuse) };
  return { commit: commitHash(value.commit, 'pin.commit', refuse) };
}

/** Whether `run` names `tag` as a word, with or without its leading v, between spaces, quotes, equals or at signs or the ends of the line. */
const namesVersion = (run, tag) => {
  const bare = tag.replace(/^v/, '');
  return run.split(VERSION_APART).some((word) => word === bare || word === `v${bare}`);
};

function pinnedRun(value, tag) {
  const run = line(value.run, 'install.run');
  if (!namesVersion(run, tag)) refuse('install.run', 'does not name the version of pin');
  return run;
}

function install(value, { tag }) {
  object(value, 'install', ...FIELDS.install);
  if (!WAYS.includes(value.way)) refuse('install.way', `must be one of ${WAYS.join(', ')}`);
  const hasInto = Object.hasOwn(value, 'into');
  if (hasInto && value.way !== 'copy') refuse('install.into', 'is only for install.way copy');
  if (value.way !== 'copy' && tag === undefined) refuse('pin', `must name a tag, since install.way is ${value.way}`);
  const hasRun = Object.hasOwn(value, 'run');
  if (value.way === 'command' && !hasRun) refuse('install.run', 'is missing');
  if (value.way !== 'command' && hasRun) refuse('install.run', 'is only for install.way command');
  const files = list(value.files, 'install.files', item);
  if (value.way === 'copy' && files.length === 0) refuse('install.files', 'must name a file for install.way copy');
  return {
    way: value.way,
    ...(hasRun ? { run: pinnedRun(value, tag) } : {}),
    files,
    seeds: list(value.seeds, 'install.seeds', item),
    outside: list(value.outside, 'install.outside', line),
    ...(hasInto ? { into: intoOf(value.into, files, { refuse, object }) } : {}),
  };
}

function words(value, field) {
  if (value === undefined) return {};
  return Object.fromEntries(plainNames(value, field).map((name) => [name, line(value[name], `${field}.${name}`)]));
}

const ENTRY = 'capabilities.tasks.entry';
const TITLE = '{title}';

/** The line of a task in the kit's own task list, `value`, for a task list `read` names in a plain file. */
function entry(value, { files, words: named }) {
  line(value, ENTRY);
  if (!value.includes(TITLE)) refuse(ENTRY, `must hold ${TITLE}`);
  if (isIssue(named.task ?? '')) refuse(ENTRY, 'is for a task list in a file, and words.task is issue');
  if (!files.some(({ kind }) => kind === 'file')) refuse(ENTRY, 'needs a plain file under capabilities.tasks.files');
  return value;
}

function capability(value, key) {
  const field = `capabilities.${key}`;
  if (value === LACKS && CORE.includes(key)) refuse(field, 'is part of the core and cannot be lacked');
  if (value === LACKS) return LACKS;
  if (typeof value !== 'object' || value === null || Array.isArray(value)) refuse(field, `must be the word ${LACKS} or an object`);
  object(value, field, [], [...FIELDS.capability[1], ...(OWN_FIELDS[key] ?? [])]);
  const commands = list(value.commands, `${field}.commands`, teamCommand);
  const files = list(value.files, `${field}.files`, item);
  if (commands.length + files.length === 0) refuse(field, 'must name a command or a file');
  if (key === 'start' && commands.length === 0) refuse(`${field}.commands`, 'is missing');
  const roleTier = Object.hasOwn(value, 'roleTier') ? { roleTier: item(value.roleTier, `${field}.roleTier`) } : {};
  const read = { commands, files, words: words(value.words, `${field}.words`), ...roleTier };
  if (Object.hasOwn(value, 'entry')) return { ...read, entry: entry(value.entry, read) };
  if (!Object.hasOwn(value, 'file')) return read;
  return { ...read, file: configFile(value.file, [...files, ...commands.map(({ held }) => held)], { refuse, object }) };
}

function capabilities(value) {
  object(value, 'capabilities', CAPABILITIES, [UX_RULES]);
  const read = Object.fromEntries(CAPABILITIES.map((key) => [key, capability(value[key], key)]));
  const rules = uxRulesOf(value, { refuse, object });
  return rules === undefined ? read : { ...read, [UX_RULES]: rules };
}

function stateFolder(value, field, read) {
  const problem = stateProblem(value, read);
  if (problem !== undefined) refuse(field, problem);
  return value;
}

/** The profile `raw` holds, its lists never absent and its items read by `readItem`; stops with a ProfileError at the first field that does not fit. */
export function validProfile(raw) {
  object(raw, '', ['source', 'pin', 'install', 'capabilities'], ['beyond', 'state', 'marks']);
  const address = source(raw.source);
  const pinned = pin(raw.pin);
  const installed = install(raw.install, pinned);
  const read = capabilities(raw.capabilities);
  refuseTeamPlaces(installed, read, refuse);
  const placed = atProjectPaths({ install: installed, capabilities: read }).capabilities;
  refuseNoPlace(placed, refuse);
  return {
    source: address,
    pin: pinned,
    install: installed,
    capabilities: read,
    beyond: list(raw.beyond, 'beyond', beyond),
    state: [...new Set(list(raw.state, 'state', (value, field) => stateFolder(value, field, placed)))],
    ...(Object.hasOwn(raw, 'marks') ? { marks: marksOf(raw.marks, refuse, placed) } : {}),
  };
}

function textOf(file) {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return refuse('the file', 'cannot be read');
  }
}

function parsed(text) {
  try {
    return JSON.parse(text);
  } catch {
    return refuse('the file', 'is not valid JSON');
  }
}

/** The profile in `file`, read by `validProfile`. */
export const readProfile = (file) => validProfile(parsed(textOf(file)));
