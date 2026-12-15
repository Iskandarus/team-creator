import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LOCK_FILE, TEAM_RECORD } from '../../../.kit/kit/scripts/autopilot/kit/project.mjs';
import { GITIGNORE } from '../../../build/gitignore.mjs';
import { shippedProfile } from '../../../setup/kit-check/profile/shipped.mjs';
import { onTeamPlace } from '../../../setup/kit-check/profile/project/places.mjs';
import { VARIANTS, teamOn } from '../kit-profile/support.mjs';

test('every file the build writes lies at or in a place of the team, so no kit is copied over one', () => {
  const written = Object.values(VARIANTS).flatMap((spec) => [...teamOn(spec, shippedProfile()).keys()]);

  for (const path of [...new Set([...written, LOCK_FILE, TEAM_RECORD, GITIGNORE])]) assert.ok(onTeamPlace(`${path}/`), path);
  assert.ok(written.includes('.mcp.json') && written.includes('docs/ops/service.md') && written.includes('.claude/CLAUDE.md'));
});

test("the owner's local settings and notes are places of the team, compared case-folded", () => {
  for (const to of ['.claude/settings.local.json/', 'CLAUDE.local.md/', '.Claude/Settings.Local.json/x/', 'claude.LOCAL.md/']) assert.ok(onTeamPlace(to), to);
});
