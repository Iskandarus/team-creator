// How Claude Code matches a Bash rule, as https://code.claude.com/docs/en/permissions says it, over the text of a command that is never run.

const SEPARATORS = ['&&', '||', '|&', ';', '|', '&', '\n'];
const WRAPPER = /^(?:time|nohup|builtin|command(?!\s+-)|nice(?:\s+-n\s*-?\d+|\s+-\d+)?|stdbuf(?:\s+-[ioe]\S+)+|timeout(?:\s+-\S+)*\s+\d\S*)\s+/;
const ASSIGNMENT = /^[A-Za-z_]\w*=(?:"[^"]*"|'[^']*'|[^\s"'])*\s+/;
const CONTROL = /^(?:(?:do|then|else|if|while|until|!|\{)\s+)+/;

/** Where the quoted text that opens at `start` ends, the closing quote included. */
function quoteEnd(text, start) {
  const quote = text[start];
  let at = start + 1;
  while (at < text.length && text[at] !== quote) at += quote === '"' && text[at] === '\\' ? 2 : 1;
  return at + 1;
}

/** Where the parenthesis that opens at `start` closes. */
function parenthesisEnd(text, start) {
  let depth = 0;
  for (let at = start; at < text.length; at += 1) {
    if (text[at] === "'" || text[at] === '"') at = quoteEnd(text, at) - 1;
    else if (text[at] === '(') depth += 1;
    else if (text[at] === ')' && (depth -= 1) === 0) return at;
  }
  return text.length;
}

const insideQuotes = (quoted) => [...quoted.matchAll(/\$\(/g)].flatMap(({ index }) => partsOf(quoted.slice(index + 2, parenthesisEnd(quoted, index + 1))));

/** The commands of `line`: its parts between the separators, and those of each subshell and substitution. */
export function partsOf(line) {
  const parts = [];
  const nested = [];
  let part = '';
  for (let at = 0; at < line.length;) {
    const separator = SEPARATORS.find((sign) => line.startsWith(sign, at));
    if (line[at] === "'" || line[at] === '"') {
      const quoted = line.slice(at, quoteEnd(line, at));
      if (line[at] === '"') nested.push(...insideQuotes(quoted));
      part += quoted;
      at += quoted.length;
    } else if (line[at] === '(') {
      const end = parenthesisEnd(line, at);
      nested.push(...partsOf(line.slice(at + 1, end)));
      part += line.slice(at, end + 1);
      at = end + 1;
    } else if (separator && !/[<>]$/.test(part)) {
      parts.push(part);
      part = '';
      at += separator.length;
    } else {
      part += line[at];
      at += 1;
    }
  }
  return [...parts, part].map((text) => text.trim()).filter(Boolean).concat(nested);
}

/** `part` without the words before its program that a deny rule looks past. */
function stripped(part) {
  const rest = part.replace(CONTROL, '').replace(ASSIGNMENT, '').replace(WRAPPER, '');
  return rest === part ? part : stripped(rest);
}

const literal = (text) => text.replace(/[.+?^${}()|[\]\\]/g, '\\$&');

/** The source of the expression for `pattern`, each `*` of it any text. */
export const wild = (pattern) => pattern.split('*').map(literal).join('.*');

/** Whether the `pattern` a rule holds in its parentheses matches the whole of `command`, read with the expression's `flags`. */
export function fits(pattern, command, flags = 's') {
  const written = pattern.replace(/:\*$/, ' *');
  const bare = /^[^*]* \*$/.test(written);
  return new RegExp(`^${wild(bare ? written.slice(0, -2) : written)}${bare ? '(?: .*)?' : ''}$`, flags).test(command);
}

/** Whether `entry` is a Bash rule that matches the whole of `command`, one part of a line. */
export function matches(entry, command) {
  const rule = /^Bash\((.*)\)$/s.exec(entry);
  return rule !== null && fits(rule[1], command);
}

/** The entries of `deny` that stop `line`, each part read with and without what stands before its program. */
export const denying = (deny, line) => deny.filter((entry) => partsOf(line).some((part) => [part, stripped(part)].some((command) => matches(entry, command))));
