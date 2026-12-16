import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LOCK_FILE, TEAM_RECORD } from '../../../.kit/kit/scripts/autopilot/kit/project.mjs';
import { GITIGNORE } from '../../../build/gitignore.mjs';
import { shippedProfile } from '../../../setup/kit-check/profile/shipped.mjs';
import { onTeamPlace, placeOf } from '../../../setup/kit-check/profile/project/places.mjs';
import { VARIANTS, teamOn } from '../kit-profile/support.mjs';

const JUDGED = {
  team: ['.claude/agents/loop.md', '.Claude/Agents/x.md', '.claude', '.claude/agents', 'CLAUDE.md', 'claude.md.', 'AUTOPILOT.CONFIG.JSON'],
  local: ['.claude/settings.local.json', 'claude.LOCAL.md', 'CLAUDE.local.md.'],
  shared: ['.claude/CLAUDE.md', '.claude/claude.md', '.claude/Rules/a/b.md', '.MCP.json'],
  built: ['.github/workflows/kit.yml', 'docs/workflow/x.md', 'docs/ops/x.md', 'docs/cases/x.md', '.claude/settings.json', '.gitignore', 'autopilot-kit.lock.json', '.claude/autopilot-team.lock.json'],
  none: ['.claude/skills/loop/SKILL.md', 'docs/notes.md', 'tools/loop/x.sh', '.claude/rulesx.md', '.mcp.json.bak', 'CLAUDE.md.bak'],
};

test('TC-copy-team-places-04 the one module of places judges each file a kit writes with case folded and a trailing dot or space of each part dropped', () => {
  for (const [place, paths] of Object.entries(JUDGED)) {
    for (const path of paths) assert.equal(placeOf(path), place, path);
  }
});

test('TC-copy-team-places-04 the one module of places refuses a folder a kit is copied into at, in or over a place of the team, and takes one apart from them', () => {
  for (const folder of ['.claude/', 'docs/', '.github/', '.mcp.json/', '.claude/CLAUDE.md/', 'CLAUDE.local.md/']) assert.equal(onTeamPlace(folder), true, folder);
  for (const folder of ['.claude/skills/', '.claude/rules/kit/', 'tools/loop/']) assert.equal(onTeamPlace(folder), false, folder);
});

test('every file the build writes is a place of the team, the build or the shared files, and no folder a kit is copied into lies at one', () => {
  const written = Object.values(VARIANTS).flatMap((spec) => [...teamOn(spec, shippedProfile()).keys()]);

  for (const path of [...new Set([...written, LOCK_FILE, TEAM_RECORD, GITIGNORE])]) {
    assert.ok(['team', 'shared', 'built'].includes(placeOf(path)), path);
    assert.ok(onTeamPlace(`${path}/`), path);
  }
  assert.ok(written.includes('.mcp.json') && written.includes('docs/ops/service.md') && written.includes('.claude/CLAUDE.md'));
});

test("the owner's local settings and notes are places of the team, compared case-folded", () => {
  for (const to of ['.claude/settings.local.json/', 'CLAUDE.local.md/', '.Claude/Settings.Local.json/x/', 'claude.LOCAL.md/']) assert.ok(onTeamPlace(to), to);
});

test('TC-copy-team-places-07 the one fold of the places folds a long s as a file system that ignores case may, so .claude/agents spelt with one is the team\'s', () => {
  assert.equal(placeOf('.claude/agent\u017f/x.md'), 'team');
});
