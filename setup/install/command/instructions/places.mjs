// The places of a project whose files carry a team's instructions, rules or permissions, compared case-folded: the team's own, where a kit never writes, the personal files of Claude Code, which no kit writes, and the shared ones every agent reads, which a kit may write.

import { CONFIG_FILE } from '../../../../.kit/kit/scripts/autopilot/config/load.mjs';

const CONFIG = CONFIG_FILE.toLowerCase();

const LOCAL_FILES = ['.claude/settings.local.json', 'claude.local.md'];

const SHARED_FILES = ['.claude/claude.md', '.mcp.json'];

const SHARED_FOLDERS = ['.claude/rules/'];

const atOrUnder = (low, file) => low === file || low.startsWith(`${file}/`);

/** Whether `path` lies where a kit never writes: under .claude/agents/, or at or under CLAUDE.md or the configuration at the root; .claude and .claude/agents themselves when they are no folder. */
export function teamPlace(path) {
  const low = path.toLowerCase();
  return low === '.claude' || low === '.claude/agents' || low.startsWith('.claude/agents/') || atOrUnder(low, 'claude.md') || atOrUnder(low, CONFIG);
}

/** Whether `path` lies at or under a personal file of Claude Code: .claude/settings.local.json or CLAUDE.local.md. */
export const localPlace = (path) => LOCAL_FILES.some((file) => atOrUnder(path.toLowerCase(), file));

/** Whether `path` is a file every agent of the team reads as instructions, rules or MCP servers: .claude/CLAUDE.md, one under .claude/rules/ or .mcp.json. */
export function sharedPlace(path) {
  const low = path.toLowerCase();
  return SHARED_FILES.includes(low) || SHARED_FOLDERS.some((folder) => low.startsWith(folder));
}

/** Compares two paths by their code points, as their UTF-8 bytes sort. */
export const byCodePoint = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b));

/** The shared files among the paths a kit's installer wrote, `files` it created and tracked files it `changed`, in code-point order. */
export const sharedWritten = (files = [], changed = []) => [...new Set([...files, ...changed].filter(sharedPlace))].sort(byCodePoint);
