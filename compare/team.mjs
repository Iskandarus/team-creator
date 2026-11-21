// A team as the scorer measures it: the files of one branch of a project, read with git and never checked out, and the board the setup makes for it.

import { execFileSync } from 'node:child_process';
import { fakeBoard } from './board.mjs';

export const RECORD = '.claude/autopilot-team.lock.json';
export const CONFIG = 'autopilot.config.json';
export const AGENTS = '.claude/agents/';

function shown(repo, branch, path) {
  try {
    return execFileSync('git', ['show', `${branch}:${path}`], { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).replace(/\r\n/g, '\n');
  } catch {
    return null;
  }
}

const json = (text) => (text === null ? null : JSON.parse(text));

/** The front matter fields and the body of an agent file. */
export function agentOf(text) {
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
  const fields = Object.fromEntries((match?.[1] ?? '').split('\n').map((line) => /^(\w[\w-]*):\s*(.*)$/.exec(line)).filter(Boolean).map(([, key, value]) => [key, value.trim()]));
  const tools = (fields.tools ?? '').split(',').map((tool) => tool.trim()).filter(Boolean);
  return { name: fields.name, description: fields.description ?? '', tools, model: fields.model ?? null, body: match?.[2] ?? text };
}

function agentsOn(repo, branch) {
  const listed = execFileSync('git', ['ls-tree', '--name-only', `${branch}:${AGENTS}`], { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const names = listed.split('\n').filter((name) => name.endsWith('.md')).sort();
  return Object.fromEntries(names.map((name) => [name.replace(/\.md$/, ''), agentOf(shown(repo, branch, `${AGENTS}${name}`))]));
}

/** Everything the lines read of the team on `branch` of `repo`. */
export function teamOn(repo, branch) {
  const config = json(shown(repo, branch, CONFIG));
  if (config === null) throw new Error(`${branch} holds no ${CONFIG}`);
  const record = json(shown(repo, branch, RECORD));
  const spec = record?.spec ?? null;
  const written = Object.keys(record?.files ?? {}).sort();
  const text = (path) => shown(repo, branch, path) ?? '';
  return {
    root: repo,
    branch,
    config,
    spec,
    written,
    textAt: text,
    agents: agentsOn(repo, branch),
    claude: text('CLAUDE.md'),
    teamDoc: text('docs/workflow/team.md'),
    testCasesDoc: text('docs/workflow/test-cases.md'),
    settings: json(shown(repo, branch, '.claude/settings.json')) ?? {},
    mcp: text('.mcp.json'),
    board: fakeBoard(config, spec),
  };
}
