import { BRANCH, EXTRA_WRITES, KIT_AGENT, agentKitTeams, copyOf, trackedBytes } from './support.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { git, removeTempFolders } from '../../../support.mjs';
import { statusOf } from '../../kit-check/named-kit.mjs';
import { namedSetup } from '../../named-kit/support.mjs';
import { lines, runSetup } from '../../support.mjs';

after(removeTempFolders);

let made;

/** The stand-in whose v16 ships the kit's agent file and the go-cli team built on v16, made once. */
const teams = () => (made ??= agentKitTeams({ on16: true }));

for (const [example, path] of [['a team agent changed', '.claude/agents/reviewer.md'], ['an agent its manifest does not ship created', '.claude/agents/extra.md'], ['CLAUDE.md changed', 'CLAUDE.md']]) {
  test(`TC-kit-agent-file-06 the version's own installer that writes a team file beside its manifest has the install undone: ${example}`, async () => {
    const { kit, on16 } = teams();
    const project = copyOf(on16);
    const before = trackedBytes(project.repo);
    const fake = namedSetup({ standIn: kit.url }, { [EXTRA_WRITES]: JSON.stringify({ [path]: 'Written by the installer of the kit.\n' }) });

    const result = await runSetup(project.repo, fake.env);

    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.ok(lines(result.stderr).at(-1).includes(`the kit's installer of v16 changed ${path}, files of the team, which change only through the creator's edit`), result.stderr);
    assert.equal(git(['branch', '--list', BRANCH], project.repo), '');
    assert.equal(statusOf(project.repo), '');
    assert.deepEqual(trackedBytes(project.repo), before);
    assert.equal(existsSync(join(project.repo, KIT_AGENT)), false);
  });
}

test("TC-kit-agent-file-07 the version's own installer that changes a personal file of Claude Code has the install undone and the owner's bytes put back", async () => {
  const { kit, on16 } = teams();
  const project = copyOf(on16);
  const local = join(project.repo, '.claude', 'settings.local.json');
  const owners = '{ "permissions": { "allow": ["Bash(go test:*)"] } }\n';
  writeFileSync(local, owners);
  const fake = namedSetup({ standIn: kit.url }, { [EXTRA_WRITES]: JSON.stringify({ '.claude/settings.local.json': '{}\n' }) });

  const result = await runSetup(project.repo, fake.env);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.ok(lines(result.stderr).at(-1).includes("the kit's installer of v16 changed .claude/settings.local.json, personal files of Claude Code that no kit writes, which the setup does not take"), result.stderr);
  assert.equal(readFileSync(local, 'utf8'), owners);
  assert.equal(statusOf(project.repo), '');
  assert.equal(existsSync(join(project.repo, KIT_AGENT)), false);
});
