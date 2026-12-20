// What the creator would change in a file the project edited: the sections of a Markdown file, the fields of the configuration and the diff against the project's bytes.

import { tryGit } from '../build/git.mjs';

const OPENING = '';

function sectionsOf(text) {
  const sections = new Map();
  let title = OPENING;
  let lines = [];
  for (const line of text.replace(/\r\n/g, '\n').split('\n')) {
    const heading = /^## (.+)$/.exec(line);
    if (heading) {
      sections.set(title, lines.join('\n').trim());
      title = heading[1].trim();
      lines = [];
    } else lines.push(line);
  }
  sections.set(title, lines.join('\n').trim());
  return sections;
}

const named = (title) => (title === OPENING ? 'the opening of the file' : `the section "${title}"`);

/** One sentence per section of a Markdown file that the creator's text adds, changes or drops against `baseline`. */
export function sectionsNotApplied(baseline, creator) {
  const before = sectionsOf(baseline);
  const after = sectionsOf(creator);
  const sentences = [];
  for (const [title, text] of after) {
    if (!before.has(title)) sentences.push(`The section "${title}" was not applied.`);
    else if (before.get(title) !== text) sentences.push(`The changes to ${named(title)} were not applied.`);
  }
  for (const title of before.keys()) if (!after.has(title)) sentences.push(`The removal of ${named(title)} was not applied.`);
  return sentences;
}

const plainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

/** The dotted fields the creator's configuration sets to another value than `before`, each with its value, or `removed` for a field it drops. */
export function fieldsToSet(before, after, prefix = '') {
  const fields = [];
  for (const key of new Set([...Object.keys(before ?? {}), ...Object.keys(after)])) {
    const path = prefix === '' ? key : `${prefix}.${key}`;
    if (!(key in after)) fields.push({ path, removed: true });
    else if (plainObject(before?.[key]) && plainObject(after[key])) fields.push(...fieldsToSet(before[key], after[key], path));
    else if (JSON.stringify(before?.[key]) !== JSON.stringify(after[key])) fields.push({ path, value: after[key] });
  }
  return fields;
}

const FROM = { creator: 'as the creator wrote it', project: "as the project has it" };

/** The unified diff to the creator's new version from `against`, its earlier version or the project's file, headed by the path, or null when they hold the same lines. */
export function fileDiff(root, path, beforeFile, afterFile, against) {
  const result = tryGit(['diff', '--no-index', '--no-color', '--no-ext-diff', '--text', '--ignore-cr-at-eol', '-U3', '--', beforeFile, afterFile], root);
  const lines = result.raw.split('\n');
  const start = lines.findIndex((line) => line.startsWith('@@'));
  if (start === -1) return null;
  return [`--- ${path} (${FROM[against]})`, `+++ ${path} (the creator's new version)`, ...lines.slice(start)].join('\n').trimEnd();
}
