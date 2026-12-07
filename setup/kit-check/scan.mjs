// Text scans of a JavaScript module that never load it: its tokens with the comments dropped, the names it exports, the keys of an object it declares, and its string literals.

const NAME_START = /[A-Za-z_$]/;
const NAME_PART = /[\w$]/;
const BEFORE_EXPRESSION = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await']);
const DECLARES = new Set(['const', 'let', 'var']);

function quoted(source, at) {
  const quote = source[at];
  let value = '';
  let index = at + 1;
  while (index < source.length && source[index] !== quote && source[index] !== '\n') {
    if (source[index] === '\\') index += 1;
    value += source[index] ?? '';
    index += 1;
  }
  return { value, end: index + 1 };
}

function templatePart(source, at) {
  let value = '';
  let index = at;
  while (index < source.length && source[index] !== '`') {
    if (source[index] === '$' && source[index + 1] === '{') return { value, end: index + 2, open: true };
    if (source[index] === '\\') index += 1;
    value += source[index] ?? '';
    index += 1;
  }
  return { value, end: index + 1, open: false };
}

function regexEnd(source, at) {
  let index = at + 1;
  let inClass = false;
  while (index < source.length && source[index] !== '\n') {
    const char = source[index];
    if (char === '\\' && source[index + 1] !== '\n') index += 1;
    else if (char === '[') inClass = true;
    else if (char === ']') inClass = false;
    else if (char === '/' && !inClass) {
      index += 1;
      while (index < source.length && NAME_PART.test(source[index])) index += 1;
      return index;
    }
    index += 1;
  }
  return -1;
}

function regexMayStart(tokens) {
  const last = tokens.at(-1);
  if (!last) return true;
  if (last.type === 'punct') return !/^[)\]}]$/.test(last.value);
  return last.type === 'name' && BEFORE_EXPRESSION.has(last.value);
}

/** The tokens of `source`: names, numbers, strings, templates, regular expressions and single punctuation characters, with the comments and a shebang dropped. */
export function tokensOf(source) {
  const tokens = [];
  const templateDepths = [];
  let at = source.startsWith('#!') ? source.indexOf('\n') : 0;
  if (at === -1) return tokens;
  const resumeTemplate = (from, head) => {
    const part = templatePart(source, from);
    if (part.open) templateDepths.push(0);
    if (head || part.open) tokens.push({ type: 'template', value: null });
    return part.end;
  };
  while (at < source.length) {
    const char = source[at];
    const next = source[at + 1];
    const regex = char === '/' && next !== '/' && next !== '*' && regexMayStart(tokens) ? regexEnd(source, at) : -1;
    if (/\s/.test(char)) at += 1;
    else if (char === '/' && next === '/') at = source.indexOf('\n', at) === -1 ? source.length : source.indexOf('\n', at);
    else if (char === '/' && next === '*') at = source.indexOf('*/', at + 2) === -1 ? source.length : source.indexOf('*/', at + 2) + 2;
    else if (char === '"' || char === "'") {
      const { value, end } = quoted(source, at);
      tokens.push({ type: 'string', value });
      at = end;
    } else if (char === '`') {
      const part = templatePart(source, at + 1);
      if (part.open) templateDepths.push(0);
      tokens.push({ type: 'template', value: part.open ? null : part.value });
      at = part.end;
    } else if (char === '}' && templateDepths.at(-1) === 0) {
      templateDepths.pop();
      at = resumeTemplate(at + 1, false);
    } else if (regex !== -1) {
      tokens.push({ type: 'regex', value: source.slice(at, regex) });
      at = regex;
    } else if (NAME_START.test(char) || /\d/.test(char)) {
      let end = at + 1;
      while (end < source.length && NAME_PART.test(source[end])) end += 1;
      tokens.push({ type: /\d/.test(char) ? 'number' : 'name', value: source.slice(at, end) });
      at = end;
    } else {
      if (templateDepths.length > 0 && char === '{') templateDepths[templateDepths.length - 1] += 1;
      if (templateDepths.length > 0 && char === '}') templateDepths[templateDepths.length - 1] -= 1;
      tokens.push({ type: 'punct', value: char });
      at += 1;
    }
  }
  return tokens;
}

const isPunct = (token, value) => token?.type === 'punct' && token.value === value;
const isName = (token, value) => token?.type === 'name' && (value === undefined || token.value === value);
const keyOf = (token) => (['name', 'string', 'number'].includes(token?.type) ? token.value : null);

function exportList(tokens, from, names) {
  let index = from + 1;
  while (index < tokens.length && !isPunct(tokens[index], '}')) {
    const local = keyOf(tokens[index]);
    if (local !== null && isName(tokens[index + 1], 'as')) {
      names.add(keyOf(tokens[index + 2]));
      index += 3;
    } else {
      if (local !== null) names.add(local);
      index += 1;
    }
  }
}

/** The names `source` exports by a declaration, an export list or a re-export, with comments not counted. */
export function exportedNames(source) {
  const tokens = tokensOf(source);
  const names = new Set();
  tokens.forEach((token, index) => {
    if (!isName(token, 'export') || isPunct(tokens[index - 1], '.')) return;
    let at = index + 1;
    if (isName(tokens[at], 'async')) at += 1;
    const head = tokens[at];
    if (isName(head, 'function') || isName(head, 'class')) {
      const name = isPunct(tokens[at + 1], '*') ? tokens[at + 2] : tokens[at + 1];
      if (isName(name)) names.add(name.value);
    } else if (isName(head) && DECLARES.has(head.value) && isName(tokens[at + 1])) names.add(tokens[at + 1].value);
    else if (isName(head, 'default')) names.add('default');
    else if (isPunct(head, '{')) exportList(tokens, at, names);
    else if (isPunct(head, '*') && isName(tokens[at + 1], 'as')) names.add(keyOf(tokens[at + 2]));
  });
  names.delete(null);
  return names;
}

function declaredObject(tokens, name) {
  for (let index = 0; index < tokens.length - 3; index += 1) {
    if (isName(tokens[index]) && DECLARES.has(tokens[index].value) && isName(tokens[index + 1], name) && isPunct(tokens[index + 2], '=') && isPunct(tokens[index + 3], '{')) return index + 3;
  }
  return -1;
}

/** The keys of the object literal `source` declares as `const <name> = { ... }`, with comments not counted; empty when it declares none. */
export function objectKeys(source, name) {
  const tokens = tokensOf(source);
  const keys = new Set();
  const open = declaredObject(tokens, name);
  if (open === -1) return keys;
  let depth = 0;
  let expectKey = true;
  for (let index = open; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token.type === 'punct' && '{(['.includes(token.value)) {
      depth += 1;
      if (depth === 1) expectKey = true;
      continue;
    }
    if (token.type === 'punct' && '})]'.includes(token.value)) {
      depth -= 1;
      if (depth === 0) break;
      continue;
    }
    if (depth !== 1) continue;
    if (isPunct(token, ',')) expectKey = true;
    else if (expectKey) {
      expectKey = false;
      let at = index;
      while (isPunct(tokens[at], '*') || (['async', 'get', 'set'].includes(tokens[at]?.value) && keyOf(tokens[at + 1]) !== null)) at += 1;
      const key = keyOf(tokens[at]);
      if (key !== null) keys.add(key);
    }
  }
  return keys;
}

/** The values of the string literals of `source`, and of its templates without a substitution, with comments not counted. */
export function stringValues(source) {
  return new Set(tokensOf(source).filter((token) => (token.type === 'string' || token.type === 'template') && token.value !== null).map((token) => token.value));
}
