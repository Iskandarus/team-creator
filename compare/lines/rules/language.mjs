// The lines of the language and the owner: who is spoken to in which language, the strings file rule, the names the owner gave, and the channel.

import { close, missing, same, spoken, wrong } from '../verdict.mjs';

const SPEC = '.claude/autopilot-team.lock.json spec';

function language(reference, team) {
  const owner = team.spec?.owner?.language ?? 'unknown';
  const english = /everything that goes into git is english/i.test(team.claude);
  const value = `owner ${owner}; git English: ${english ? 'yes' : 'no'}`;
  if (owner !== reference.language.owner) return wrong(value, `the team speaks ${owner} to the owner, not ${reference.language.owner}`);
  return english ? same(value) : missing(value, 'CLAUDE.md does not keep git English');
}

function stringsRule(reference, team) {
  const text = team.claude;
  const arb = /\bARB\b/.test(text);
  const noInterfaceString = /no interface string/i.test(text);
  const stringsFiles = /only in (?:its|the) (?:\w+ )?strings files?/i.test(text);
  const value = `ARB named: ${arb ? 'yes' : 'no'}; no interface string in code: ${noInterfaceString ? 'yes' : 'no'}; strings files rule: ${stringsFiles ? 'yes' : 'no'}`;
  if (arb && noInterfaceString) return same(value);
  if (arb || noInterfaceString || stringsFiles) return close(value, 'the strings rule is said without the ARB file or the interface string rule');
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
  { id: 'L28', line: 'Language', category: 'language', evidence: `${SPEC}.owner.language, CLAUDE.md`, judge: language },
  { id: 'L29', line: 'ARB exception', category: 'language', evidence: 'CLAUDE.md', judge: stringsRule },
  { id: 'L30', line: 'Names from the owner', category: 'language', evidence: `${SPEC}.project`, judge: names },
  { id: 'L31', line: 'Channel', category: 'language', evidence: `${SPEC}.owner.channel, .mcp.json`, judge: channel },
];
