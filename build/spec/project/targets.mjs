// The build targets, the lowest privacy level and the budget of a team spec, each refused unless a chosen target holds it.

import { CLAUDE_CODE, PRIVACY_LEVELS } from '../../render/targets/known.mjs';
import { list, object, oneOf, refuse, text } from '../fields.mjs';

const CURRENCY = /^[A-Z]{3}$/;
const LOCAL_ONLY = PRIVACY_LEVELS.at(-1);
const PERIODS = ['task', 'day'];

const rank = (level) => PRIVACY_LEVELS.indexOf(level);
const levelOf = (value, field) => oneOf(value, field, PRIVACY_LEVELS);

function targetsOf(value, known) {
  const seen = new Set();
  return list(value, 'targets', (item, at) => {
    oneOf(item, at, Object.keys(known));
    if (seen.has(item)) refuse(at, 'repeats a target');
    seen.add(item);
    return item;
  });
}

function statedOf(value, chosen, known) {
  object(value, 'providerPrivacy', Object.keys(value ?? {}));
  return Object.fromEntries(Object.entries(value).map(([name, level]) => {
    const field = `providerPrivacy.${name}`;
    if (!chosen.includes(name)) refuse(field, 'is not a chosen target');
    const fixed = known[name].providerLevel;
    if (fixed !== null) refuse(field, `has a fixed level, ${fixed}, which is not stated`);
    const { sendsCodeTo } = known[name];
    if (sendsCodeTo !== undefined && level === LOCAL_ONLY) refuse(field, `cannot be ${LOCAL_ONLY}: ${name} sends the code of the project to ${sendsCodeTo}`);
    return [name, levelOf(level, field)];
  }));
}

function limitOf(value, field) {
  const { money, planShare } = object(value, field, ['money', 'planShare']);
  if (money === undefined && planShare === undefined) refuse(field, 'must name money, planShare or both');
  if (money !== undefined && !(Number.isFinite(money) && money > 0)) refuse(`${field}.money`, 'must be a number above 0');
  if (planShare !== undefined && !(Number.isInteger(planShare) && planShare >= 1 && planShare <= 100)) refuse(`${field}.planShare`, 'must be a whole number from 1 to 100');
  return { ...(money === undefined ? {} : { money }), ...(planShare === undefined ? {} : { planShare }) };
}

function budgetOf(value) {
  object(value, 'budget', ['currency', ...PERIODS], PERIODS);
  const limits = Object.fromEntries(PERIODS.map((period) => [period, limitOf(value[period], `budget.${period}`)]));
  const paid = PERIODS.some((period) => limits[period].money !== undefined);
  if (value.currency === undefined) return paid ? refuse('budget.currency', 'is missing') : limits;
  if (!paid) refuse('budget.currency', 'stands with no money in the budget');
  return { currency: text(value.currency, 'budget.currency', CURRENCY, 'must be three capital letters, as USD'), ...limits };
}

function refuseRaises(spec, chosen, known) {
  const raises = [
    ...spec.roles.map((role) => [`roles.${role.name}.privacy`, role.privacy]),
    ...spec.securityPaths.map((path, at) => [`securityPaths[${at}].privacy`, path.privacy]),
  ];
  for (const [field, level] of raises.filter(([, level]) => level !== undefined)) {
    if (spec.privacy === undefined) refuse(field, 'needs privacy, the lowest level of the project');
    if (rank(level) < rank(spec.privacy)) refuse(field, `is ${level}, below ${spec.privacy}, the privacy of the project`);
    if (level !== spec.privacy && !chosen.some((name) => known[name].raised)) refuse(field, `raises the level of the project, which no chosen target holds (${chosen.join(', ')})`);
  }
}

function refuseProvidersBelow(privacy, chosen, stated, known) {
  for (const name of chosen) {
    const level = known[name].providerLevel ?? stated[name];
    if (rank(level ?? PRIVACY_LEVELS[0]) >= rank(privacy)) continue;
    const has = level ?? `${PRIVACY_LEVELS[0]}: none is stated in providerPrivacy, so it counts as ${PRIVACY_LEVELS[0]}`;
    refuse('privacy', `is ${privacy}, and the provider of ${name} is ${has}`);
  }
}

function refuseUnheld(field, chosen, known) {
  if (!chosen.some((name) => known[name][field])) refuse(field, `is held by no chosen target (${chosen.join(', ')})`);
}

/** The fields `targets`, `privacy`, `providerPrivacy` and `budget` of `raw`, those it gives, checked against the `known` targets and against the levels of the roles and security paths of `spec`. */
export function targetFields(raw, spec, known) {
  const targets = raw.targets === undefined ? undefined : targetsOf(raw.targets, known);
  const chosen = targets ?? [CLAUDE_CODE];
  const privacy = raw.privacy === undefined ? undefined : levelOf(raw.privacy, 'privacy');
  const stated = raw.providerPrivacy === undefined ? undefined : statedOf(raw.providerPrivacy, chosen, known);
  const budget = raw.budget === undefined ? undefined : budgetOf(raw.budget);
  refuseRaises({ ...spec, privacy }, chosen, known);
  if (privacy !== undefined) {
    refuseProvidersBelow(privacy, chosen, stated ?? {}, known);
    refuseUnheld('privacy', chosen, known);
  }
  if (budget !== undefined) refuseUnheld('budget', chosen, known);
  return Object.fromEntries(Object.entries({ targets, privacy, providerPrivacy: stated, budget }).filter(([, value]) => value !== undefined));
}
