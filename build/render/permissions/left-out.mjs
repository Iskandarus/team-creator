// The checks of a spec in the order of the settings, and the ones the settings leave out.

import { commandLine } from '../context.mjs';
import { entryOf } from './check-entry.mjs';

const listOf = (value) => (Array.isArray(value) ? value : []);

/** The checks of a spec or a configuration: `checks.always`, the checks of each area, then `dependencies`. */
export function checksInOrder(spec) {
  const areas = listOf(spec?.checks?.areas).flatMap((area) => listOf(area?.checks));
  return [...listOf(spec?.checks?.always), ...areas, ...listOf(spec?.dependencies)].filter((check) => Array.isArray(check?.run));
}

/** The command lines the settings give no entry, each once, as the agents' files show them. */
function leftOutLines(spec) {
  return [...new Set(checksInOrder(spec).filter(({ run }) => entryOf(run) === null).map(({ run }) => commandLine(run)))];
}

/** `text` in a code span that holds it whole and on one line. */
export function codeSpan(text) {
  const flat = text.replace(/\r\n|\n|\r/g, '\\n');
  const mark = '`'.repeat(Math.max(0, ...[...flat.matchAll(/`+/g)].map(([run]) => run.length)) + 1);
  return `${mark}${flat}${mark}`;
}

/** The line that says the settings leave `text` out. */
export const askedLine = (text) => `- The settings do not allow ${codeSpan(text)} by themselves: an agent asks before it runs it.`;

const ADVICE = '- A check put into a script file of the project, as `bash scripts/check.sh`, is allowed once the spec names that file.';

/** The lines of the section on the checks of `spec` the settings leave out, or none. */
export function leftOutSectionLines(spec) {
  const lines = leftOutLines(spec);
  return lines.length === 0 ? [] : [...lines.map(askedLine), ADVICE];
}
