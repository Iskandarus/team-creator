// The named runs of the creator's live attempts: where each source comes from, the commit its copy starts from, the files the copy leaves out, and the words of stacks its project does not use.

import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FACTS = fileURLToPath(new URL('../../runs/', import.meta.url));

/** The starting states: no team file at all, or the project's own files with none of the creator's. */
export const START = { noTeam: 'no-team', ownTeam: 'own-team' };

const PDM_WORDS = ['Flutter', 'dart', 'ARB', 'emulator', 'adb', 'Supabase', 'pen.dev', 'TDLib'];

const run = (name, fields) => ({ name, folder: join(FACTS, name), ...fields });

export const RUNS = {
  'agent-office-empty': run('agent-office-empty', { repository: 'Iskandarus/agent-office', commit: '21326bd7', variable: 'CREATOR_AGENT_OFFICE_SOURCE', start: START.noTeam, state: 'its README alone', forbidden: ['emulator', 'adb', 'Android', 'Supabase', 'pen.dev', 'TDLib'] }),
  'secretgram-description': run('secretgram-description', { repository: 'Iskandarus/secretgram', commit: 'b20808a', variable: 'CREATOR_SECRETGRAM_SOURCE', start: START.noTeam, state: 'its description and design documents, without .claude/CLAUDE.md', forbidden: ['Supabase', 'pen.dev'] }),
  'pdm-no-team': run('pdm-no-team', { repository: 'Iskandarus/photo-duplicates-manager', commit: '2a686473', variable: 'CREATOR_PDM_SOURCE', start: START.noTeam, state: 'its code without CLAUDE.md and .claude/', forbidden: PDM_WORDS }),
  'pdm-own-claude': run('pdm-own-claude', { repository: 'Iskandarus/photo-duplicates-manager', commit: '2a686473', variable: 'CREATOR_PDM_SOURCE', start: START.ownTeam, state: 'its code with its own CLAUDE.md and .claude/', forbidden: PDM_WORDS }),
  'tgrm-rebuild-client': run('tgrm-rebuild-client', { repository: 'Iskandarus/tg-resource-manager', commit: 'a9289cd2', variable: 'CREATOR_REBUILD_SOURCE', start: START.noTeam, state: 'its product without its team', forbidden: [] }),
};

export const runNames = (table = RUNS) => Object.keys(table);
