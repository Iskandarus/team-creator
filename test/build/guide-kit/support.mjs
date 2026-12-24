// The creator's documents as text: a section, its sentences, the items of a numbered list, and the relative links that lead nowhere.

import { existsSync, readFileSync, statSync } from 'node:fs';
import { posix } from 'node:path';
import { CLONE, sectionOf } from '../../support.mjs';

export const DOCUMENTS = ['guide.md', 'SKILL.md', 'references/questions.md', 'references/interview.md'];

const inClone = (path) => `${CLONE}${path}`;

/** The text of the clone's file `path`, its line ends read as LF. */
export const readDocument = (path) => readFileSync(inClone(path), 'utf8').replace(/\r\n/g, '\n');

/** The section `## <heading>` of the clone's file `path`, up to the next heading of its level. */
export const sectionIn = (path, heading) => sectionOf(readDocument(path), heading);

/** The sentences of `text`, its lines joined. */
export const sentencesOf = (text) => text.replace(/\n+/g, ' ').split(/(?<=\.)\s+/);

/** The items of the numbered list of `text`, each without its number. */
export const numberedItems = (text) => text.split('\n').filter((line) => /^\d+\. /.test(line)).map((line) => line.replace(/^\d+\. /, ''));

/** The rows of the first table of `text` below its header, each as its cells. */
export function tableRows(text) {
  const rows = text.split('\n').filter((line) => line.startsWith('|'));
  return rows.slice(2).map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim()));
}

/** The anchor GitHub gives the heading `heading`. */
export const slugOf = (heading) => heading.toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, '').replace(/ /g, '-');

/** Every anchor of the headings of the clone's Markdown file `path`, a repeated heading with its number. */
function anchorsOf(path) {
  const seen = new Map();
  const headings = readDocument(path).replace(/```[\s\S]*?```/g, '').split('\n').filter((line) => /^#{1,6} /.test(line));
  return headings.map((line) => {
    const slug = slugOf(line.replace(/^#+ /, '').trim());
    const count = seen.get(slug) ?? 0;
    seen.set(slug, count + 1);
    return count === 0 ? slug : `${slug}-${count}`;
  });
}

/** Why the link `target` of the clone's file `from` leads nowhere, or null when it resolves; a link with a scheme is not followed. */
function deadReason(from, target) {
  if (/^[a-z][a-z0-9+.-]*:/i.test(target)) return null;
  const [path, anchor] = target.split('#');
  const file = path === '' ? from : posix.normalize(posix.join(posix.dirname(from), path));
  if (!existsSync(inClone(file))) return 'no such file';
  if (anchor === undefined) return null;
  if (statSync(inClone(file)).isDirectory() || !file.endsWith('.md')) return 'an anchor of no Markdown file';
  return anchorsOf(file).includes(anchor) ? null : 'no such heading';
}

/** The relative links of the clone's file `path` that lead to no file or to no heading of it, each as `<path> -> <target>: <why>`. */
export function deadLinksOf(path) {
  const text = readDocument(path).replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
  return [...text.matchAll(/\]\(([^)\s]+)\)/g)].map(([, target]) => [target, deadReason(path, target)]).filter(([, why]) => why !== null).map(([target, why]) => `${path} -> ${target}: ${why}`);
}
