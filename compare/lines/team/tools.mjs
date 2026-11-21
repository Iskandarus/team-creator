// The lines of the tools: the authors', the readers', the testers' and the fixer's, read from the front matter of their agent files.

import { close, listed, missing, same, sameSet, spoken, without, wrong } from '../verdict.mjs';
import { roleMap, teamRoles, testerGroups } from './roles.mjs';

const WRITERS = ['Edit', 'Write'];

const mcpOf = (tools, word) => tools.some((tool) => tool.startsWith('mcp__') && tool.toLowerCase().includes(word));

const plain = (tools) => tools.filter((tool) => !tool.startsWith('mcp__'));

const toolsText = (entries) => listed(entries.map(([name, tools]) => `${name}: ${tools.join(' ') || 'none'}`));

function authorTools(reference, team) {
  const { author, authorMcp } = reference.tools;
  const entries = teamRoles(team).filter((role) => team.agents[role.name]).map((role) => [role.name, team.agents[role.name].tools]);
  const value = toolsText(entries);
  if (entries.length === 0) return missing(value, 'no author agent');
  const lacking = entries.filter(([, tools]) => without(author, tools).length > 0);
  if (lacking.length > 0) return wrong(value, lacking.map(([name, tools]) => `${name} lacks ${spoken(without(author, tools))}`).join('; '));
  const notes = [];
  const withMcp = new Map();
  for (const { name, team: role } of roleMap(reference, team)) if (role && authorMcp[name]) withMcp.set(role.name, authorMcp[name]);
  for (const [name, word] of withMcp) if (!mcpOf(team.agents[name]?.tools ?? [], word)) notes.push(`${name} has no ${word} MCP`);
  for (const [name, tools] of entries) {
    const extra = without(plain(tools), author);
    if (extra.length > 0) notes.push(`${name} adds ${spoken(extra)}`);
    if (!withMcp.has(name) && tools.some((tool) => tool.startsWith('mcp__'))) notes.push(`${name} adds an MCP`);
  }
  return notes.length > 0 ? close(value, notes.join('; ')) : same(value);
}

function readerTools(reference, team) {
  const names = ['test-designer', 'reviewer'];
  const entries = names.filter((name) => team.agents[name]).map((name) => [name, team.agents[name].tools]);
  const value = toolsText(entries);
  const writing = entries.filter(([, tools]) => tools.some((tool) => WRITERS.includes(tool)));
  if (writing.length > 0) return wrong(value, writing.map(([name, tools]) => `${name} has ${spoken(tools.filter((tool) => WRITERS.includes(tool)))}`).join('; '));
  if (entries.length < names.length) return missing(value, `${spoken(without(names, entries.map(([name]) => name)))} has no agent file`);
  const differ = entries.filter(([, tools]) => !sameSet(tools, reference.tools.reader));
  return differ.length > 0 ? close(value, differ.map(([name]) => `${name} has other tools`).join('; ')) : same(value);
}

function testerTools(reference, team) {
  const { tester, testerMcp } = reference.tools;
  const entries = testerGroups(team).filter(({ agent }) => team.agents[agent]).map(({ agent }) => [agent, team.agents[agent].tools]);
  const value = toolsText(entries);
  if (entries.length === 0) return Object.keys(reference.roles.testers).length === 0 ? same(value) : missing(value, 'no tester agent');
  const writing = entries.filter(([, tools]) => tools.some((tool) => WRITERS.includes(tool)));
  if (writing.length > 0) return wrong(value, writing.map(([name]) => `${name} can write files`).join('; '));
  const notes = [];
  for (const [name, tools] of entries) {
    if (!sameSet(plain(tools), tester)) notes.push(`${name} has ${plain(tools).join(' ')}`);
    if (testerMcp && !mcpOf(tools, testerMcp)) notes.push(`${name} has no ${testerMcp} MCP`);
  }
  return notes.length > 0 ? close(value, notes.join('; ')) : same(value);
}

function fixer(reference, team) {
  const agent = team.agents.fixer;
  if (!agent) return missing('none', 'no fixer agent');
  const value = `${agent.tools.join(' ')}; model ${agent.model}`;
  const lacking = without(reference.tools.author, agent.tools);
  if (lacking.length > 0) return wrong(value, `the fixer lacks ${spoken(lacking)}`);
  if (agent.model !== reference.tools.fixerModel) return close(value, `model ${agent.model}, not ${reference.tools.fixerModel}`);
  return same(value);
}

export const TOOL_LINES = [
  { id: 'L06', line: 'Author tools', category: 'tools', evidence: '.claude/agents/<role>.md tools', judge: authorTools },
  { id: 'L07', line: 'Reader tools', category: 'tools', evidence: '.claude/agents/test-designer.md, reviewer.md tools', judge: readerTools },
  { id: 'L08', line: 'Tester tools', category: 'tools', evidence: '.claude/agents/qa-*.md tools', judge: testerTools },
  { id: 'L09', line: 'Fixer', category: 'tools', evidence: '.claude/agents/fixer.md', judge: fixer },
];
