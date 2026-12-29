// The roles and the testers of the team spec: names, folders, tools, strength, kinds of work and the decisions files each reads.

import { PRIVACY_LEVELS } from '../render/targets/known.mjs';
import { NAME, folder, list, object, oneOf, refuse, text, texts } from './fields.mjs';

export const READ_ONLY_AGENTS = ['test-designer', 'reviewer', 'fixer'];
const RESERVED = [...READ_ONLY_AGENTS, 'qa-both'];
const TOOL = /^(Read|Grep|Glob|Edit|Write|Bash|WebFetch|WebSearch|mcp__[A-Za-z0-9_-]+)$/;
const MODELS = ['haiku', 'sonnet', 'opus'];
export const TIERS = ['light', 'main', 'strong'];
const WORK = ['plan', 'code', 'review', 'test', 'mechanical'];
const REVIEWS = ['lead', 'reviewer'];
const GROUPS = ['desktop', 'mobile', 'browser'];
const LEVEL = /^device-[a-z0-9-]+$/;
const TESTER = /^qa-[a-z0-9-]+$/;
const DEVICE_KIND_LEVEL = /^device-(?:emulators?|simulators?)$/;

export const AUTHOR_TOOLS = ['Read', 'Grep', 'Glob', 'Edit', 'Write', 'Bash'];
export const TESTER_TOOLS = ['Read', 'Grep', 'Glob', 'Bash'];

const COMMON = ['title', 'description', 'duties', 'reason', 'tools', 'model', 'tier', 'work', 'decisions', 'rules', 'traps'];

const phrase = (value, field) => text(value, field).trim().replace(/\.$/, '');

function tools(value, field, fallback) {
  if (value === undefined) return fallback;
  return list(value, field, (item, at) => text(item, at, TOOL, 'is not a tool name'));
}

function decisions(value, field, files) {
  if (value === undefined) return null;
  return list(value, field, (item, at) => {
    if (!files.includes(item)) refuse(at, 'is not a file of decisionFiles');
    return item;
  }, { empty: true });
}

/** The `model` or the `tier` a member starts on: the tier `main` for one that gives neither and none beside a model; `tierGiven` is whether the spec names it. */
function strength({ model, tier }, field) {
  if (tier === undefined) return model === undefined ? { tier: 'main', tierGiven: false } : { model: oneOf(model, `${field}.model`, MODELS), tierGiven: false };
  oneOf(tier, `${field}.tier`, TIERS);
  if (model !== undefined) refuse(`${field}.tier`, 'stands beside model: give one of the two');
  return { tier, tierGiven: true };
}

const work = (value, field, fallback) => (value === undefined ? fallback : [...new Set(list(value, field, (item, at) => oneOf(item, at, WORK)))]);

function member(value, field, files, { tools: fallbackTools, work: fallbackWork }) {
  return {
    title: text(value.title, `${field}.title`),
    description: text(value.description, `${field}.description`),
    duties: phrase(value.duties, `${field}.duties`),
    reason: phrase(value.reason, `${field}.reason`),
    tools: tools(value.tools, `${field}.tools`, fallbackTools),
    ...strength(value, field),
    work: work(value.work, `${field}.work`, fallbackWork),
    decisions: decisions(value.decisions, `${field}.decisions`, files),
    rules: texts(value.rules, `${field}.rules`),
    traps: texts(value.traps, `${field}.traps`),
  };
}

export function roles(value, files) {
  const owners = new Map();
  const read = Object.entries(object(value, 'roles', Object.keys(value ?? {}))).map(([name, role]) => {
    const field = `roles.${name}`;
    text(name, field, NAME, 'is not a lowercase name');
    if (RESERVED.includes(name) || TESTER.test(name)) refuse(field, 'is the name of an agent every team has or of a tester');
    if (GROUPS.includes(name)) refuse(field, `is the name of a tester group (${GROUPS.join(', ')}), which the kit keeps apart from the roles: name the layer for what it holds, as shell or web`);
    object(role, field, ['folders', 'review', 'privacy', ...COMMON], ['folders']);
    const folders = list(role.folders, `${field}.folders`, (item, at) => {
      const owned = folder(item, at);
      if (owners.has(owned)) refuse(`${field}.folders`, `repeats a folder of roles.${owners.get(owned)}`);
      owners.set(owned, name);
      return owned;
    });
    if (folders.some((inner) => folders.some((outer) => inner !== outer && inner.startsWith(outer)))) refuse(`${field}.folders`, 'holds a folder inside another of its own');
    const review = role.review === undefined ? 'reviewer' : oneOf(role.review, `${field}.review`, REVIEWS);
    const privacy = role.privacy === undefined ? {} : { privacy: oneOf(role.privacy, `${field}.privacy`, PRIVACY_LEVELS) };
    return { name, folders, review, ...privacy, ...member(role, field, files, { tools: AUTHOR_TOOLS, work: ['code'] }) };
  });
  if (read.length === 0) refuse('roles', 'must name at least one role');
  return read;
}

export function testers(value = {}, deviceCheck, files) {
  const groups = new Map();
  return Object.entries(object(value, 'testers', Object.keys(value ?? {}))).map(([name, tester]) => {
    const field = `testers.${name}`;
    text(name, field, TESTER, 'must be named qa-<name>');
    object(tester, field, ['group', 'level', 'build', ...COMMON], ['group', 'level']);
    const group = oneOf(tester.group, `${field}.group`, GROUPS);
    if (groups.has(group)) refuse(`${field}.group`, `repeats the group of testers.${groups.get(group)}`);
    groups.set(group, name);
    if (group === 'mobile' && deviceCheck.kind !== 'emulator') refuse(`${field}.group`, 'mobile needs deviceCheck.kind emulator');
    if (group === 'browser' && deviceCheck.kind !== 'browser') refuse(`${field}.group`, 'browser needs deviceCheck.kind browser');
    const read = member(tester, field, files, { tools: TESTER_TOOLS, work: ['test'] });
    if (read.tools.some((tool) => tool === 'Edit' || tool === 'Write')) refuse(`${field}.tools`, 'gives a tester Edit or Write; a tester edits nothing');
    const level = text(tester.level, `${field}.level`, LEVEL, 'must be device-<name>');
    if (DEVICE_KIND_LEVEL.test(level)) refuse(`${field}.level`, 'is named for a kind of device: name the platform it checks, as device-android or device-windows');
    return { name, group, level, build: texts(tester.build, `${field}.build`), ...read };
  });
}
