// The record of a rebuild run: the facts each stand-in answer cites, the questions answered only by the fallback, and the transcript in keyboard characters.

import { STACK_AND_REPOSITORY, TESTING, numberedItems, technicalWords } from '../checks.mjs';

const TAG = /\[((?:F\d{2}|fallback)(?:\s*,\s*(?:F\d{2}|fallback))*)\]/g;

/** The fact IDs and fallbacks a text cites, in order. */
export const citationsOf = (text) => [...text.matchAll(TAG)].flatMap(([, inside]) => inside.split(',').map((item) => item.trim()));

/** The numbered answers of a reply, each with what it cites; only an unindented number opens an answer, and a reply with no number is one answer. */
export function answersIn(reply) {
  const starts = [...reply.matchAll(/(?:^|\n)(?:\*\*)?(\d+)[.)](?:\*\*)?\s+/g)];
  const parts = starts.length === 0 ? [{ number: null, text: reply }] : starts.map((start, index) => ({ number: Number(start[1]), text: reply.slice(start.index, starts[index + 1]?.index).trim() }));
  return parts.map((part) => ({ ...part, cites: citationsOf(part.text) }));
}

export const isTechnical = (question) => technicalWords(question).length > 0 || STACK_AND_REPOSITORY.test(question) || TESTING.test(question);

/** The questions a reply answered with the fallback alone, technical or not; an answer that also cites a fact counts as answered. */
export function fallbacksOf(message, reply) {
  const asked = numberedItems(message).filter(({ text }) => text.includes('?'));
  return answersIn(reply).filter(({ cites }) => cites.length > 0 && cites.every((cite) => cite === 'fallback')).map(({ number, text }) => {
    const question = asked.find((item) => item.number === number)?.text ?? message;
    return { number, question, answer: text, technical: isTechnical(question) };
  });
}

const KEYBOARD = [
  [/[\u2010-\u2015\u2212]/g, '-'],
  [/[\u2018\u2019\u201a\u201b\u2032]/g, "'"],
  [/[\u201c\u201d\u201e\u201f\u2033\u00ab\u00bb]/g, '"'],
  [/\u2026/g, '...'],
  [/[\u2022\u00b7\u2023\u2043\u25cf\u25aa]/g, '-'],
  [/\u2192/g, '->'],
  [/\u2190/g, '<-'],
  [/\u2265/g, '>='],
  [/\u2264/g, '<='],
  [/\u2260/g, '!='],
  [/\u00d7/g, 'x'],
  [/\u2713|\u2714|\u2705/g, 'yes'],
  [/[\u00a0\u2000-\u200b\u202f]/g, ' '],
];

/** `text` in keyboard characters: typographic glyphs replaced, an issue-number hash spelled as a word, the named folders shortened, anything else outside ASCII as `?`. */
export function keyboardText(text, folders = []) {
  let out = text.replace(/\r\n/g, '\n');
  for (const [folder, name] of folders) out = out.split(folder).join(name).split(folder.replace(/\\/g, '/')).join(name);
  for (const [pattern, ascii] of KEYBOARD) out = out.replace(pattern, ascii);
  out = out.replace(/(?<![&\w/]|\]\()#(?=[1-9]\d{0,4}(?![\w-]))/g, 'number ');
  return out.replace(/[^\x20-\x7e\n\t]/g, '?').replace(/\t/g, '  ').replace(/[ ]+$/gm, '');
}

/** The transcript of a run as Markdown: each creator message and stand-in reply in order, the reply with the facts it cites. */
export function transcriptOf({ title, intro, turns, folders = [] }) {
  const out = [`# ${title}`, '', keyboardText(intro, folders)];
  turns.forEach((turn, index) => {
    out.push('', `## Turn ${index + 1}`, '', '**Creator:**', '', keyboardText(turn.creator.trim(), folders));
    if (turn.reply !== null) {
      const cites = [...new Set(citationsOf(turn.reply))];
      out.push('', `**Owner (stand-in), citing ${cites.length === 0 ? 'nothing' : cites.join(', ')}${turn.go ? ', the go' : ''}:**`, '', keyboardText(turn.reply.trim(), folders));
    }
  });
  return `${out.join('\n').replace(/\n{3,}/g, '\n\n')}\n`;
}
