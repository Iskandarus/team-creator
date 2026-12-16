import { FROM, TO, intoAt, intoKit, intoProfile, intoSpec } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { absentKit, buildOn } from '../../build/described-kit/support.mjs';
import { projectWithOrigin, removeTempFolders } from '../../support.mjs';
import { hasCreatorFolder, statusOf } from '../kit-check/named-kit.mjs';
import { describeProfile, lineOf } from '../kit-profile/support.mjs';

after(removeTempFolders);

const NOT_IN_PROJECT = 'kit profile: install.into.to must be a plain folder inside the project.';
const NOT_IN_KIT = 'kit profile: install.into.from must be a plain folder inside the kit.';
const TEAMS = 'kit profile: install.into.to lies where the team keeps its own files.';

const toOf = (to) => intoAt({ from: FROM, to });

const FAULTS = [
  ...['../outside/', '/etc/kit/', 'C:/kit/', 'C:kit/', '.claude\\skills\\', '.claude/skills/loop', './', '.claude//skills/', '.git/hooks/', '.claude./agents/', 'CLAUDE~1/agents/', 'skills /'].map((to) => [`to ${to}`, toOf(to), NOT_IN_PROJECT]),
  ...['../', '/'].map((from) => [`from ${from}`, intoAt({ from, to: TO }), NOT_IN_KIT]),
  ['no to', intoAt({ from: FROM }), 'kit profile: install.into.to is missing.'],
  ['an extra key at', intoAt({ from: FROM, to: TO, at: 'x/' }), 'kit profile: install.into.at is not a field.'],
  ['into on the way command', { install: { way: 'command', run: './install.sh', into: { from: FROM, to: TO } } }, 'kit profile: install.into is only for install.way copy.'],
  ['a file outside from', { install: { files: ['README.md'] } }, 'kit profile: install.files[0] does not lie in install.into.from.'],
];

const TEAM_PLACES = ['.claude/agents/', '.claude/agents/loop/', '.Claude/Agents/', '.claude/', 'CLAUDE.md/', 'claude.md/x/', 'autopilot.config.json/', '.mcp.json/', '.claude/settings.json/', '.github/', '.github/workflows/', 'docs/', 'docs/workflow/', 'docs/ops/', 'docs/cases/'];

/** Holds the check of the profile `changes` make of INTO on a kit that is not there, and the build of a spec on it, to refusing it by `line` with nothing fetched or written. */
function assertRefused(changes, line) {
  const kit = absentKit();
  const described = describeProfile(intoProfile(kit, changes));
  assert.deepEqual([described.status, described.stdout, described.stderr, described.left], [1, lineOf({ ok: false, reason: line }), '', []]);
  const { repo } = projectWithOrigin();

  const built = buildOn(repo, intoSpec(kit, changes));

  assert.deepEqual([built.status, built.stdout, built.stderr], [1, '', `${line}\n`]);
  assert.deepEqual([statusOf(repo), hasCreatorFolder(repo), built.left], ['', false, []]);
}

for (const [name, changes, line] of FAULTS) {
  test(`TC-copy-into-folder-04 a profile whose install.into does not fit is refused by the field before anything is fetched: ${name}`, () => assertRefused(changes, line));
}

for (const to of TEAM_PLACES) {
  test(`TC-copy-into-folder-05 a folder to copy into at, in or over a place of the team is refused before anything is fetched: ${to}`, () => assertRefused(toOf(to), TEAMS));
}

test('TC-copy-into-folder-05 a folder to copy into apart from the places of the team is taken', () => {
  const kit = intoKit();
  for (const to of [TO, '.claude/skills/', 'tools/loop/']) {
    const described = describeProfile(intoProfile(kit, toOf(to)));

    assert.equal(described.status, 0, to + described.stdout + described.stderr);
    assert.equal(JSON.parse(described.stdout).ok, true, to);
    assert.deepEqual(described.left, [], to);
  }
});
