// Whether a question is asked: each part of its condition against what is known, and what only a reader can judge.

import { CLAUDE_CODE, KNOWN_TARGETS } from '../render/targets/known.mjs';
import { isGiven } from './answers.mjs';

export const JUDGE = 'judge';

const UNLESS = 'judgeUnless';

const DEFAULT_KIT = 'default';

const valueOf = ({ known }, key) => known[key];

const isKnown = (state, key) => isGiven(valueOf(state, key)) || state.judged[key] === true;

/** Whether the team is planned on a kit other than the default one: a named one before a folder of the project, one installed in it or one of the lock, unless the owner took the default one instead. */
function isOtherKit(state) {
  if (['kitWithoutQuestions', 'kitWithoutBoard'].some((key) => valueOf(state, key) === DEFAULT_KIT)) return false;
  const named = valueOf(state, 'kit');
  if (isGiven(named)) return named !== DEFAULT_KIT;
  const ofLock = ['kitOfLock', 'kitOfUnreadLock'].map((key) => valueOf(state, key)).filter(isGiven);
  return valueOf(state, 'kitFolder') === true || state.kits.length > 0 || ofLock.some((value) => value !== DEFAULT_KIT);
}

/** The targets the owner chose, none while the question is open. */
const targetsOf = (state) => (isGiven(valueOf(state, 'targets')) ? valueOf(state, 'targets') : []);

/** Whether `value` was found and holds something the owner can confirm: an empty list, an empty object and `false` hold nothing. */
const isFinding = (value) => isGiven(value) && value !== false && (typeof value !== 'object' || Object.keys(value).length > 0);

/** The parts of a condition, each by its word: whether what it asks for holds in `state`. */
const PARTS = {
  mode: (state, mode) => state.mode === mode,
  answer: (state, wanted) => Object.entries(wanted).every(([key, values]) => values.includes(valueOf(state, key))),
  open: (state, keys) => !keys.some((key) => isKnown(state, key)),
  ruledOut: (state, keys) => keys.every((key) => state.judged[key] === false && !isGiven(valueOf(state, key)) && !isFinding(state.found[key])),
  setting: ({ settings }, name) => settings.includes(name),
  clouds: ({ clouds }, least) => clouds.length >= least,
  kitLock: ({ kitLock }, kinds) => kinds.includes(kitLock?.kind),
  kits: ({ kits }) => kits.length === 0,
  otherKit: isOtherKit,
  kitVersions: ({ kitVersion }) => isGiven(kitVersion.installed) && isGiven(kitVersion.recorded) && kitVersion.installed !== kitVersion.recorded,
  targetsKnown: (state, least) => Object.keys(KNOWN_TARGETS).length >= least,
  otherTarget: (state, wanted) => targetsOf(state).some((name) => name !== CLAUDE_CODE) === wanted,
  targetChosen: (state, name) => targetsOf(state).includes(name),
  any: (state, conditions) => conditions.some((condition) => holds(condition, state)),
  not: (state, condition) => !holds(condition, state),
  settled: ({ isSettled }) => isSettled,
  each: () => true,
};

export const WORDS = [...Object.keys(PARTS), JUDGE, UNLESS];

/** Whether every part of `condition` a script can decide holds in `state`. */
export function holds(condition, state) {
  return Object.entries(condition).every(([word, wanted]) => [JUDGE, UNLESS].includes(word) || wanted === undefined || PARTS[word](state, wanted));
}

/** Whether the question is asked in `state`: true, false, or JUDGE while its reader has not judged the rest of its condition. */
export function isAsked({ key, level, condition, confirm, skip }, state) {
  if (level === 'Developer' && state.level !== 'Developer') return false;
  if (!holds(condition, state)) return false;
  if (confirm === true && isFinding(state.found[key])) return true;
  if (skip !== undefined) return state.judged[key] !== false;
  const { judge, judgeUnless } = condition;
  if (judge === undefined || (judgeUnless !== undefined && holds(judgeUnless, state))) return true;
  return state.judged[key] ?? JUDGE;
}
