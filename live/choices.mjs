// Reads a dry run's choices: the topics an owner left to the creator, the choice stated for each, and the summary before the go.
// They check that the words are there, not that a reason is true or that a role is the right one. A "decide yourself" on a topic outside CSVTIDY_DEFERRED is not checked.

import { numberedItems } from './checks.mjs';

/** The topics `runs/csvtidy-developer/answers.md` leaves to the creator with "decide yourself". */
export const CSVTIDY_DEFERRED = [
  { topic: 'staticcheck', pattern: /\bstaticcheck\b/i },
  { topic: 'tasks at once and the round cap', pattern: /\b(?:at once|at a time|in parallel|parallel|round cap|rounds? (?:cap|limit)|(?:review|fix) rounds?|\d+ rounds?)\b/i },
];

const DEFER = /\bdecide yourself\b|\byou decide\b/i;

function numberedAnswers(reply) {
  const starts = [...reply.matchAll(/(?:^|\s)(\d+)[.)]\s+/g)];
  if (starts.length === 0) return [{ number: null, text: reply }];
  return starts.map((start, index) => ({ number: Number(start[1]), text: reply.slice(start.index, starts[index + 1]?.index) }));
}

/** The topics a reply leaves to the creator: an answer "decide yourself" that names the topic, or answers the question that does. */
export function deferredTopics(message, reply, topics) {
  const asked = numberedItems(message);
  const questionOf = (number) => (number === null ? message : asked.filter((item) => item.number === number).map(({ text }) => text).join('\n'));
  return topics.filter(({ pattern }) => numberedAnswers(reply).some(({ number, text }) => DEFER.test(text) && (pattern.test(text) || pattern.test(questionOf(number)))));
}

const REASON = /\b(?:because|since|so that|given that|as (?:it|they|there|the|your|you|only))\b/i;

/** Whether a message states a choice on the topic: one line that names the topic and gives a reason. */
export const statesChoice = (message, pattern) => message.split('\n').some((line) => pattern.test(line) && REASON.test(line));

export const HEADINGS = ['roles', 'testers', 'not taken', 'language', 'questions', 'merges', 'secrets', 'first tasks'];

const EXTRA_WORDS = 2;

const hasWords = (words, heading) => {
  const wanted = heading.split(' ');
  return words.length <= wanted.length + EXTRA_WORDS && words.some((_, start) => wanted.every((word, offset) => words[start + offset] === word));
};

const BULLET = /^\s*[-*]\s/;

function headingOf(line) {
  if (BULLET.test(line)) return undefined;
  const bare = line.replace(/[#*_`]/g, '').replace(/^\s*\d+[.)]\s*/, '').trim().toLowerCase();
  const words = bare.split(/:| \(|,/)[0].trim().split(/\s+/);
  return HEADINGS.find((heading) => hasWords(words, heading));
}

/** The lines of a summary under each heading of the guide, from the heading's own line on. */
export function sectionsOf(summary) {
  const sections = new Map();
  let current = null;
  for (const line of summary.split('\n')) {
    current = headingOf(line) ?? current;
    if (current) sections.set(current, [...(sections.get(current) ?? []), line]);
  }
  return sections;
}

const namedIn = (name, line) => new RegExp(`(?:^|[^a-z0-9-])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:[^a-z0-9-]|$)`, 'i').test(line);

function explains(lines, name) {
  const line = lines.find((text) => namedIn(name, text));
  return line !== undefined && line.replace(/[`*]/g, '').trim().split(/\s+/).length >= 6;
}

/** What the summary before the go misses of what it must name; a role is read in its Roles section and a tester in its Testers section when the summary has them. */
export function summaryGaps(summary, roles, testers = []) {
  const sections = sectionsOf(summary);
  const all = summary.split('\n');
  const gaps = [];
  for (const role of roles) if (!explains(sections.get('roles') ?? all, role)) gaps.push(`the role ${role} with a reason`);
  for (const tester of testers) if (!explains(sections.get('testers') ?? all, tester)) gaps.push(`the tester ${tester} with what it checks`);
  if (!/not taken|instead|rather than|alternative|did not (?:take|choose)|left out/i.test(summary)) gaps.push('the alternative not taken');
  if (!/language|english/i.test(summary)) gaps.push('the language');
  if (!/\bbot\b|\bchat\b/i.test(summary)) gaps.push('the channel for questions');
  if (!/merge/i.test(summary)) gaps.push('who merges');
  return gaps;
}
