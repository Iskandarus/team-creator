// The first tasks of the team spec: the first issues of the roadmap, in the owner's order, each with one type label and a slug.

import { NAME, list, object, oneOf, refuse, text } from './fields.mjs';

export const TASK_TYPES = ['enhancement', 'bug', 'documentation'];
const MAX_TITLE = 256;
const MAX_SLUG = 40;
const SHELL_UNSAFE = /["%^&|<>\r\n]/;

/** The slug a title gives: lowercase words joined by hyphens, cut at a word to at most 40 characters. */
export function slugOf(title) {
  const words = title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
  let slug = '';
  for (const word of words) {
    const longer = slug === '' ? word : `${slug}-${word}`;
    if (longer.length > MAX_SLUG) break;
    slug = longer;
  }
  return slug || words[0]?.slice(0, MAX_SLUG) || '';
}

function task(value, field) {
  object(value, field, ['title', 'type', 'goal', 'slug'], ['title', 'type']);
  const title = text(value.title, `${field}.title`).trim();
  if (title.length > MAX_TITLE) refuse(`${field}.title`, `is longer than the ${MAX_TITLE} characters of an issue title`);
  if (SHELL_UNSAFE.test(title)) refuse(`${field}.title`, 'holds a character gh cannot take on Windows: one of " % ^ & | < >');
  const slug = value.slug === undefined ? slugOf(title) : text(value.slug, `${field}.slug`, NAME, 'is not a lowercase name');
  if (!NAME.test(slug) || slug.length > MAX_SLUG) refuse(`${field}.slug`, `must be a lowercase name of at most ${MAX_SLUG} characters; give one when the title has no Latin word`);
  return {
    title,
    type: oneOf(value.type, `${field}.type`, TASK_TYPES),
    goal: value.goal === undefined ? `${title.replace(/\.$/, '')}.` : text(value.goal, `${field}.goal`).trim(),
    slug,
  };
}

export function firstTasks(value = []) {
  const read = list(value, 'firstTasks', task, { empty: true });
  read.forEach((item, index) => {
    const earlier = read.slice(0, index);
    const sameTitle = earlier.findIndex((other) => other.title === item.title);
    if (sameTitle !== -1) refuse(`firstTasks[${index}].title`, `repeats the title of firstTasks[${sameTitle}]`);
    const sameSlug = earlier.findIndex((other) => other.slug === item.slug);
    if (sameSlug !== -1) refuse(`firstTasks[${index}].slug`, `repeats the slug of firstTasks[${sameSlug}]`);
  });
  return read;
}
