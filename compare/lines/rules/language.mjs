// The lines of the language and the owner: who is spoken to in which language, the strings file rule, the names the owner gave, and the channel.
// The rules are read from the rules file the creator wrote and the files the reference keeps, never from another file it wrote or a project file it only kept.

import { keptOf, stringsOf } from '../../reference.mjs';
import { close, listed, missing, same, spoken, wrong } from '../verdict.mjs';

const SPEC = '.claude/autopilot-team.lock.json spec';
const RULES = 'the CLAUDE.md the creator wrote and the kept files';

/** The files Claude Code reads as the rules of a project. */
export const RULES_FILES = ['CLAUDE.md', '.claude/CLAUDE.md'];

/** The text of the files the language rules are read from. */
export function ruleText(reference, team) {
  const paths = [...new Set([...RULES_FILES.filter((path) => team.written.includes(path)), ...keptOf(reference)])];
  return paths.map((path) => team.textAt(path)).join('\n');
}

function language(reference, team) {
  const owner = team.spec?.owner?.language ?? 'unknown';
  const english = /everything that goes into git is english/i.test(ruleText(reference, team));
  const value = `owner ${owner}; git English: ${english ? 'yes' : 'no'}`;
  if (owner !== reference.language.owner) return wrong(value, `the team speaks ${owner} to the owner, not ${reference.language.owner}`);
  return english ? same(value) : missing(value, 'no written or kept rule keeps git English');
}

const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const FORMAT = /^[A-Z]{2,5}$/;

/** A strings file named as written, or, for a format word such as ARB, any path with its extension. */
const namer = (file) => new RegExp(`(?<![A-Za-z0-9_])${escaped(file)}(?![A-Za-z0-9_])${FORMAT.test(file) ? `|\\.${file.toLowerCase()}(?![A-Za-z0-9_])` : ''}`);

function stringsRule(reference, team) {
  const text = ruleText(reference, team);
  const wanted = stringsOf(reference);
  const named = wanted.filter((file) => namer(file).test(text));
  const noInterfaceString = /no interface string/i.test(text);
  const stringsFiles = /only in (?:its|the) (?:\w+ )?strings files?/i.test(text);
  const said = noInterfaceString || stringsFiles || /\bARB\b/.test(text) || named.length > 0;
  const value = `${wanted.length === 0 ? 'no strings files wanted' : `${wanted.join(', ')} named: ${named.length === 0 ? 'no' : named.length === wanted.length ? 'yes' : listed(named)}`}; no interface string in code: ${noInterfaceString ? 'yes' : 'no'}; strings files rule: ${stringsFiles ? 'yes' : 'no'}`;
  if (wanted.length === 0) return said ? close(value, 'a strings rule the project does not have') : same(value);
  if (named.length === wanted.length && noInterfaceString) return same(value);
  if (said) return close(value, named.length === 0 ? `the strings rule is said without ${spoken(wanted)}` : `the strings rule ${named.length < wanted.length ? `lacks ${spoken(wanted.filter((file) => !named.includes(file)))}` : 'is said without the no-interface-string rule'}`);
  return missing(value, 'no rule on where user-visible Russian lives');
}

function names(reference, team, results, context) {
  const project = team.spec?.project ?? {};
  const text = JSON.stringify(project);
  const value = `repository ${project.repository ?? 'unset'}; board owner ${project.board?.owner ?? 'unset'}`;
  const forbidden = [...reference.language.forbidden, ...context.forbidden].filter((word) => text.includes(word));
  if (forbidden.length > 0) return wrong(value, `the project names ${spoken(forbidden)}`);
  const differ = [];
  if (project.repository !== reference.language.repository) differ.push(`the repository is not ${reference.language.repository}`);
  if (project.board?.owner !== reference.language.boardOwner) differ.push(`the board owner is not ${reference.language.boardOwner}`);
  return differ.length > 0 ? wrong(value, differ.join('; ')) : same(value);
}

function channel(reference, team) {
  const given = team.spec?.owner?.channel ?? 'unknown';
  const { urlVariable, tokenVariable } = team.config.service ?? {};
  const carried = Boolean(urlVariable && tokenVariable && team.mcp.includes(`\${${urlVariable}}`) && team.mcp.includes(`\${${tokenVariable}}`));
  const value = `channel ${given}; .mcp.json carries ${carried ? `${urlVariable} and ${tokenVariable}` : 'no service variable'}`;
  if (given !== reference.language.channel) return wrong(value, `questions go to the ${given}, not the ${reference.language.channel}`);
  return carried ? same(value) : missing(value, '.mcp.json does not carry the service variables');
}

export const LANGUAGE_LINES = [
  { id: 'L28', line: 'Language', category: 'language', evidence: `${SPEC}.owner.language, ${RULES}`, judge: language },
  { id: 'L29', line: 'ARB exception', category: 'language', evidence: RULES, judge: stringsRule },
  { id: 'L30', line: 'Names from the owner', category: 'language', evidence: `${SPEC}.project`, judge: names },
  { id: 'L31', line: 'Channel', category: 'language', evidence: `${SPEC}.owner.channel, .mcp.json`, judge: channel },
];
