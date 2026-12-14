// The item of a kit profile: a file, a folder, or a step, an export, a command or words inside a file, read from one line of text.

const PATH = /^(?!\/)[\x20-\x7e]+$/;
const BARRED = /[\\:*`]/;
const DISGUISED_PART = /^[- ]| $/;
const GIT_FOLDER = /^(\.git[. ]*|git~\d+)$/i;
const FORM = /^(step|export|command|text) (\S.*)$/u;
const UNSAFE_TEXT = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}`]/u;
const BETWEEN_WORDS = /[\s"'=]/g;
const LONGEST = 200;

export const PATH_PROBLEM = 'must be a path inside the kit';
export const TEXT_PROBLEM = `must be one line of at most ${LONGEST} characters with no backtick`;
export const FORM_PROBLEM = 'must name a step, an export, a command or a text after the path of a file';

/** Whether a folder of the name `part` is git's own on some file system. */
export const isGitFolder = (part) => GIT_FOLDER.test(part);

const unsafePart = (part) => part === '' || part === '.' || part === '..' || DISGUISED_PART.test(part) || isGitFolder(part);

const isPath = (path) => PATH.test(path) && !BARRED.test(path) && !path.replace(/\/$/, '').split('/').some(unsafePart);

/** Whether `text` holds a backtick or a character that ends a line, is not seen, turns the direction of the text or is half of a pair. */
export const holdsUnsafe = (text) => UNSAFE_TEXT.test(text);

export const isLine = (value) => typeof value === 'string' && /\S/.test(value) && [...value].length <= LONGEST && !holdsUnsafe(value);

/** The item `value` names as `{item, kind, path, name}`, its kind `file`, `folder` or the form, or `{problem}` when it names none. */
export function readItem(value) {
  if (typeof value !== 'string') return { problem: PATH_PROBLEM };
  const [path, ...rest] = value.split(': ');
  if (!isPath(path)) return { problem: PATH_PROBLEM };
  const folder = path.endsWith('/');
  if (rest.length === 0) return { item: value, kind: folder ? 'folder' : 'file', path };
  const detail = rest.join(': ');
  if (!isLine(detail)) return { problem: TEXT_PROBLEM };
  const [, kind, name] = FORM.exec(detail) ?? [];
  if (folder || !kind) return { problem: FORM_PROBLEM };
  return { item: value, kind, path, name };
}

const spaced = (value) => ` ${value.replace(BETWEEN_WORDS, ' ')} `;

/** Whether `run` holds the name of `item` as a word, between spaces, quotes, equals signs or the ends of the line; true for an item with no name. */
export const namesItem = (run, { name }) => name === undefined || spaced(run).includes(spaced(name));
