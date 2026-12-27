// The questions of the interview as data, in the order they are asked, and the fields of the team spec no question fills.

import { readFileSync } from 'node:fs';

const FILES = ['start', 'product', 'running', 'working', 'checks', 'developer', 'closing'];

const read = (name) => JSON.parse(readFileSync(new URL(`./questions/${name}.json`, import.meta.url), 'utf8'));

export const QUESTIONS = FILES.flatMap(read);

/** The fields of the team spec the creator derives by itself, from the answers and from the project's files. */
export const DERIVED = ['spec', 'service', 'dependencies', 'qa', 'decisionFiles', 'notTaken'];

/** The fields that wait on an answer, each with the condition a question fills it on. */
export const FIELDS_ON = { ux: { answer: { ui: [true] } } };

const ASKED_SETTINGS = QUESTIONS.map(({ condition }) => condition.setting).filter(Boolean);

const YES_OR_NO = [true, false];

/** What an answer on a setting of a kit's own description may be. */
function acceptedBy({ kind, whole, above, choices }) {
  const values = choices.map(({ value }) => value);
  if (kind === 'oneOf') return { oneOf: values };
  if (kind === 'yesNo') return { oneOf: [...new Set([...YES_OR_NO, ...values])] };
  return { oneOf: values, number: true, above, whole };
}

const ofSetting = (question, setting) => ({
  ...question,
  key: `otherSettings.${setting.field}`,
  ask: setting.question,
  condition: { ...question.condition, each: undefined },
  fills: [`otherSettings.${setting.field}`],
  options: setting.choices.map(({ value, leads }) => ({ value, says: leads })),
  recommended: { value: setting.default, why: "the kit's own value" },
  accepts: acceptedBy(setting),
});

/** `question` with the kit's own value as the recommended one where its description gives it. */
function withKitsValue(question, described) {
  const own = described.find(({ field }) => field === question.condition.setting);
  return own === undefined ? question : { ...question, recommended: { value: own.default, why: "the kit's own value" } };
}

/** The questions for a kit whose own description lists the settings `described`: each of those no other question asks takes the place of the one written for them. */
export function questionsFor(described = []) {
  const others = described.filter(({ field }) => !ASKED_SETTINGS.includes(field));
  return QUESTIONS.flatMap((question) => (question.condition.each === undefined ? [withKitsValue(question, described)] : others.map((setting) => ofSetting(question, setting))));
}
