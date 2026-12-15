// Reads a TOML text line by line as far as the creator reads TOML: tables `[a.b]` and one-line values (a string, a whole number, true or false, a list of strings) under a plain key; anything else is kept as a part it does not read.

const BARE = /^[A-Za-z0-9_-]+/;
const BASIC = /^"((?:[^"\\\x00-\x1f\x7f]|\\(?:["\\bfnrt]|u[0-9A-Fa-f]{4}|U[0-9A-Fa-f]{8}))*)"/;
const LITERAL = /^'([^'\x00-\x08\x0a-\x1f\x7f]*)'/;
const INTEGER = /^[+-]?(?:0|[1-9](?:_?[0-9])*)/;
const BOOLEAN = /^(?:true|false)/;
const REST = /^[ \t]*(?:#.*)?$/;
const ESCAPES = { b: '\b', t: '\t', n: '\n', f: '\f', r: '\r', '"': '"', '\\': '\\' };

const unescape = (text) => text.replace(/\\(u[0-9A-Fa-f]{4}|U[0-9A-Fa-f]{8}|.)/g, (_, code) => (code.length > 1 ? String.fromCodePoint(Number.parseInt(code.slice(1), 16)) : ESCAPES[code]));

function stringAt(text) {
  if (text.startsWith('"""') || text.startsWith("'''")) return null;
  const basic = BASIC.exec(text);
  if (basic) return { value: unescape(basic[1]), length: basic[0].length };
  const literal = LITERAL.exec(text);
  return literal ? { value: literal[1], length: literal[0].length } : null;
}

function listAt(text) {
  const values = [];
  let at = 1;
  const space = () => {
    while (text[at] === ' ' || text[at] === '\t') at += 1;
  };
  space();
  while (text[at] !== ']') {
    const read = stringAt(text.slice(at));
    if (read === null) return null;
    values.push(read.value);
    at += read.length;
    space();
    if (text[at] === ',') at += 1;
    else if (text[at] !== ']') return null;
    space();
  }
  return { value: values, length: at + 1 };
}

function tokenAt(text) {
  if (text.startsWith('[')) return listAt(text);
  if (text.startsWith('"') || text.startsWith("'")) return stringAt(text);
  const integer = INTEGER.exec(text);
  if (integer) return { value: Number(integer[0].replace(/_/g, '')), length: integer[0].length };
  const boolean = BOOLEAN.exec(text);
  return boolean ? { value: boolean[0] === 'true', length: boolean[0].length } : null;
}

/** The one-line value at the start of `text` as `{value, length}`, when only spaces and a comment follow it; else null. */
function valueAt(text) {
  const read = tokenAt(text);
  return read !== null && REST.test(text.slice(read.length)) ? read : null;
}

function partAt(text) {
  const bare = BARE.exec(text);
  if (bare) return { value: bare[0], length: bare[0].length, quoted: false };
  const read = stringAt(text);
  return read === null ? null : { ...read, quoted: true };
}

/** The parts of a key or a table name, `quoted` when one of them is not a plain word; null when it is not a key. */
function keyParts(text) {
  const parts = [];
  let quoted = false;
  let rest = text.trim();
  for (;;) {
    const read = partAt(rest);
    if (read === null) return null;
    quoted ||= read.quoted;
    parts.push(read.value);
    rest = rest.slice(read.length).trimStart();
    if (rest === '') return { parts, quoted };
    if (!rest.startsWith('.')) return null;
    rest = rest.slice(1).trimStart();
  }
}

const LONG_QUOTES = ['"""', "'''"];

/** The offset just past the multi-line string that opens at `at` in `text`, or -1 when it does not close. */
function pastLongString(text, at) {
  const quote = text.slice(at, at + 3);
  for (let next = at + 3; next < text.length; next += 1) {
    if (quote === '"""' && text[next] === '\\') next += 1;
    else if (text.startsWith(quote, next)) {
      let past = next + 3;
      while (text[past] === quote[0] && past < next + 5) past += 1;
      return past;
    }
  }
  return -1;
}

/** The offset just past the value that opens `text` with a bracket or a multi-line string, its strings and comments followed over lines; -1 when the text ends first or a one-line string in it does not close. */
function endOfValue(text) {
  let depth = 0;
  for (let at = 0; at < text.length; at += 1) {
    const character = text[at];
    if (LONG_QUOTES.some((quote) => text.startsWith(quote, at))) {
      const past = pastLongString(text, at);
      if (past === -1) return -1;
      at = past - 1;
    } else if (character === '"' || character === "'") {
      const read = stringAt(text.slice(at));
      if (read === null) return -1;
      at += read.length - 1;
    } else if (character === '#') {
      at = text.indexOf('\n', at);
      if (at === -1) return -1;
    } else if (character === '[' || character === '{') depth += 1;
    else if (character === ']' || character === '}') depth -= 1;
    if (depth === 0) return at + 1;
  }
  return -1;
}

/** The index of the last line of a value that starts on line `index` after `=` as `text`, past the lines a multi-line value runs over; null when the reader cannot follow it to its end. */
function lastLineOf(lines, index, text) {
  if (!['[', '{', ...LONG_QUOTES].some((mark) => text.startsWith(mark))) return index;
  const rest = [text, ...lines.slice(index + 1)].join('\n');
  const end = endOfValue(rest);
  return end === -1 ? null : index + (rest.slice(0, end).match(/\n/g)?.length ?? 0);
}

const HEADER = /^\s*(\[\[?)(.*?)(\]\]?)\s*(?:#.*)?$/;

/** The lines of `text` with what the creator reads of them: `tables` by dotted name with the line of their header and of their last entry, `entries` by dotted key with their line and the span of the value, `others` the keys and tables of any other shape (an empty one when the text cannot be followed to its end), and `firstHeader`. */
export function tomlLines(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  const tables = new Map([['', { header: -1, last: null }]]);
  const entries = new Map();
  const others = [];
  let table = { parts: [], readable: true };
  let firstHeader = null;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (/^\s*(?:#.*)?$/.test(line)) continue;
    const header = HEADER.exec(line);
    if (header && header[1].length === header[3].length) {
      firstHeader ??= index;
      const read = keyParts(header[2]);
      table = { parts: read?.parts ?? [], readable: read !== null && !read.quoted && header[1] === '[' };
      if (table.readable) tables.set(table.parts.join('.'), { header: index, last: index });
      else others.push(table.parts);
      continue;
    }
    const equals = line.indexOf('=');
    const key = equals === -1 ? null : keyParts(line.slice(0, equals));
    if (key === null) {
      others.push(table.parts);
      continue;
    }
    const start = equals + 1 + (line.slice(equals + 1).length - line.slice(equals + 1).trimStart().length);
    const parts = [...table.parts, ...key.parts];
    const value = valueAt(line.slice(start));
    const end = value === null ? lastLineOf(lines, index, line.slice(start)) : index;
    if (end === null) others.push([]);
    const last = end ?? lines.length - 1;
    if (table.readable) tables.get(table.parts.join('.')).last = last;
    if (table.readable && !key.quoted && key.parts.length === 1 && value !== null) entries.set(parts.join('.'), { line: index, start, end: start + value.length, value: value.value });
    else others.push(parts);
    index = last;
  }
  return { lines, tables, entries, others, firstHeader };
}
