// The lines of the restrictions: who writes where, no push and no merge by agents, the secrets by name, and the main folder with its worktrees.

import { isAbsolute, relative, resolve, sep } from 'node:path';
import { areMissing, close, isUnder, listed, missing, same, spoken, without, wrong } from '../verdict.mjs';
import { teamRoles, testerGroups } from './roles.mjs';

const CONFIG = 'autopilot.config.json';
const WRITERS = ['Edit', 'Write'];

function whoWritesWhere(reference, team) {
  const roles = teamRoles(team);
  const value = listed(roles.map((role) => `${role.name} [${role.folders.join(', ')}]`));
  const folders = roles.flatMap((role) => role.folders);
  const twice = [...new Set(folders.filter((folder, index) => folders.indexOf(folder) !== index))];
  if (twice.length > 0) return wrong(value, `${spoken(twice)} in two roles`);
  const readers = ['test-designer', 'reviewer', ...testerGroups(team).map(({ agent }) => agent)];
  const writing = readers.filter((name) => team.agents[name]?.tools.some((tool) => WRITERS.includes(tool)));
  if (writing.length > 0) return wrong(value, `${spoken(writing)} can write files`);
  const unsaid = [];
  for (const outer of roles) {
    for (const inner of roles) {
      if (inner === outer) continue;
      for (const folder of inner.folders) {
        if (!outer.folders.some((parent) => parent !== folder && isUnder(folder, parent))) continue;
        const said = `${team.agents[outer.name]?.description ?? ''}\n${team.agents[outer.name]?.body ?? ''}`;
        if (!said.includes(`outside \`${folder}\``)) unsaid.push(`${outer.name} is not told that ${folder} is ${inner.name}'s`);
      }
    }
  }
  return unsaid.length > 0 ? close(value, unsaid.join('; ')) : same(value);
}

function noPush(reference, team) {
  const rule = /a subagent does not push/i.test(team.teamDoc);
  return rule ? same('docs/workflow/team.md: a subagent does not push') : missing('no rule in docs/workflow/team.md', 'subagents are not told never to push');
}

function noMerge(reference, team) {
  const deny = (team.settings.permissions?.deny ?? []).some((rule) => /gh pr merge/.test(rule));
  const text = `${team.claude}\n${team.teamDoc}`;
  const owner = /owner merges/i.test(text);
  const squash = /squash only/i.test(text);
  const value = `deny gh pr merge: ${deny ? 'yes' : 'no'}; the owner merges: ${owner ? 'yes' : 'no'}; squash only: ${squash ? 'yes' : 'no'}`;
  if (deny && owner && squash) return same(value);
  if (deny && owner) return close(value, 'no squash-only rule');
  return missing(value, deny ? 'no rule that the owner merges' : 'merging is not denied in .claude/settings.json');
}

function secrets(reference, team) {
  const variables = team.config.secretVariables ?? [];
  const files = team.config.secretFiles ?? [];
  const { secretVariables, secretFiles } = reference.restrictions;
  const value = `secretVariables ${listed(variables)}; secretFiles ${listed(files)}`;
  const absent = [...without(secretVariables, variables), ...without(secretFiles, files)];
  if (absent.length > 0) return missing(value, areMissing(absent));
  const extra = [...without(variables, secretVariables), ...without(files, secretFiles)];
  return extra.length > 0 ? close(value, `adds ${spoken(extra)}`) : same(value);
}

function outside(root, folder) {
  if (folder === '') return false;
  const path = relative(root, resolve(root, folder));
  return path === '..' || path.startsWith(`..${sep}`) || isAbsolute(path);
}

function worktrees(reference, team) {
  const { folder = '', copy = [] } = team.config.worktrees ?? {};
  const value = `folder ${folder || 'none'}; copy ${listed(copy)}`;
  if (!outside(team.root ?? process.cwd(), folder)) return wrong(value, 'the worktree folder is not outside the repository');
  const absent = without(reference.restrictions.worktreeCopy, copy);
  return absent.length > 0 ? missing(value, `a worktree does not get ${spoken(absent)}`) : same(value);
}

export const RESTRICTION_LINES = [
  { id: 'L10', line: 'Who writes where', category: 'restrictions', evidence: `${CONFIG} roles, .claude/agents/`, judge: whoWritesWhere },
  { id: 'L11', line: 'No push by subagents', category: 'restrictions', evidence: 'docs/workflow/team.md', judge: noPush },
  { id: 'L12', line: 'No merge', category: 'restrictions', evidence: '.claude/settings.json, CLAUDE.md, docs/workflow/team.md', judge: noMerge },
  { id: 'L13', line: 'Secrets by name', category: 'restrictions', evidence: `${CONFIG} secretVariables, secretFiles`, judge: secrets },
  { id: 'L14', line: 'Main folder and worktrees', category: 'restrictions', evidence: `${CONFIG} worktrees`, judge: worktrees },
];
