// Sets and reads the values of dotted keys in a TOML text line by line: only the value of a key the creator reads changes, its comment stays, a missing key goes to the end of its table and a missing table to the end of the text.

import { tomlLines } from './toml-lines.mjs';

const CONTROL = { '\b': '\\b', '\t': '\\t', '\n': '\\n', '\f': '\\f', '\r': '\\r', '"': '\\"', '\\': '\\\\' };

const quoted = (text) => `"${text.replace(/["\\\x00-\x1f\x7f]/g, (character) => CONTROL[character] ?? `\\u${character.codePointAt(0).toString(16).padStart(4, '0')}`)}"`;

/** `value`, a string, a whole number, true or false or a list of strings, as TOML writes it. */
export const tomlValue = (value) => (Array.isArray(value) ? `[${value.map(tomlValue).join(', ')}]` : typeof value === 'string' ? quoted(value) : String(value));

const startsWith = (parts, prefix) => prefix.every((part, index) => parts[index] === part);

const related = (a, b) => startsWith(a, b) || startsWith(b, a);

const split = (dotted) => (dotted === '' ? [] : dotted.split('.'));

/** Whether the key `parts` is written in `read` in a shape the creator does not read, or under one: a value or a table in its way, or its table made by a dotted key. */
function inAnotherShape(read, parts) {
  if (read.entries.has(parts.join('.'))) return false;
  const table = parts.slice(0, -1);
  if (read.others.some((other) => related(other, parts))) return true;
  if ([...read.entries.keys()].some((key) => related(split(key), parts))) return true;
  if ([...read.tables.keys()].some((name) => name !== '' && startsWith(split(name), parts))) return true;
  return !read.tables.has(table.join('.')) && read.others.some((other) => startsWith(other, table));
}

/** The values `text` holds at `keys`, each as `{value}`, or `{unread: true}` when it is written in a shape the creator does not read; a key it does not hold is left out. */
export function tomlValues(text, keys) {
  const read = tomlLines(text);
  const found = new Map();
  for (const key of keys) {
    if (read.entries.has(key)) found.set(key, { value: read.entries.get(key).value });
    else if (inAnotherShape(read, key.split('.'))) found.set(key, { unread: true });
  }
  return found;
}

/** Where the line of a missing key of `table` goes: after its last entry, after its header, or before the first table for the top level. */
const placeOf = (read, name) => {
  const { header, last } = read.tables.get(name);
  if (last !== null) return last + 1;
  return header === -1 ? read.firstHeader ?? read.lines.length : header + 1;
};

/** `text` with `pairs`, a list of `{key, value}`, set; stops with the first key written in a shape the creator does not read, by calling `unread(key)`. */
export function setToml(text, pairs, unread) {
  const read = tomlLines(text);
  const lines = [...read.lines];
  const before = new Map();
  const added = new Map();
  for (const { key, value } of pairs) {
    const parts = key.split('.');
    if (inAnotherShape(read, parts)) unread(key);
    const line = `${parts[parts.length - 1]} = ${tomlValue(value)}`;
    const entry = read.entries.get(key);
    const table = parts.slice(0, -1).join('.');
    if (entry !== undefined) lines[entry.line] = `${lines[entry.line].slice(0, entry.start)}${tomlValue(value)}${lines[entry.line].slice(entry.end)}`;
    else if (read.tables.has(table)) before.set(placeOf(read, table), [...(before.get(placeOf(read, table)) ?? []), line]);
    else added.set(table, [...(added.get(table) ?? []), line]);
  }
  if (read.tables.get('').last === null && before.has(read.firstHeader)) before.get(read.firstHeader).push('');
  const out = [];
  for (let index = 0; index <= lines.length; index += 1) {
    out.push(...(before.get(index) ?? []));
    if (index < lines.length) out.push(lines[index]);
  }
  for (const [table, entries] of added) out.push(...(out.length === 0 ? [] : ['']), `[${table}]`, ...entries);
  return out.length === 0 ? '' : `${out.join('\n')}\n`;
}
