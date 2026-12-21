import { TEAM_RECORD, git, specOf } from '../support.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { absentKit, buildOn, forkSpec, mergedTeam, specOn } from '../../build/described-kit/support.mjs';
import { creatorFolder, forkKit, moveForkTag, statusOf } from '../../setup/kit-check/named-kit.mjs';
import { loopKit, noSuchSource } from '../../setup/kit-profile/support.mjs';
import { filesUnder, removeTempFolders, tempFolder } from '../../support.mjs';

after(removeTempFolders);

const DEFAULT_SOURCE = 'https://github.com/Iskandarus/autopilot-kit.git';

function stateOf(repo) {
  const folder = creatorFolder(repo);
  return { status: statusOf(repo), main: git(['rev-parse', 'main'], repo), record: readFileSync(join(repo, TEAM_RECORD)), creator: filesUnder(folder).map((path) => [path, readFileSync(join(folder, path), 'utf8')]) };
}

/** Builds `spec` on the merged team of `repo`, the owner's kit sent to `standIn` when given, and holds the run to a stop with `text` alone and nothing written. */
function assertStops(repo, spec, text, standIn) {
  const before = stateOf(repo);

  const run = buildOn(repo, spec, standIn);

  assert.deepEqual([run.status, run.stdout, run.stderr], [1, '', `${text}\n`]);
  assert.deepEqual(stateOf(repo), before);
  assert.deepEqual(run.left, []);
}

const otherKit = (source) => `the team on main runs on the kit ${source}, and an edit does not move it to another one; nothing was written`;

test('TC-described-kit-05 an edit after the tag moved to a kit that is not as its profile says stops, and none of its code runs', () => {
  const marker = join(tempFolder('described-marker-'), 'marker');
  const kit = forkKit();
  const spec = forkSpec(kit);
  const { repo } = mergedTeam(spec);
  moveForkTag(kit, marker);

  assertStops(repo, spec, `the kit at v3 of ${kit.url} is not as its profile describes it, and nothing was written; it does not hold:\n- longRuns: scripts/autopilot/relay.mjs`);
  assert.equal(existsSync(marker), false);
});

test('TC-described-kit-05 an edit does not move a team on a described kit to another kit, described or not', () => {
  const kit = loopKit();
  const { repo } = mergedTeam(specOn(kit));

  for (const spec of [specOn(absentKit()), specOf('go-cli')]) assertStops(repo, spec, otherKit(kit.url));
});

test('an edit does not move a team on the default kit to a described one, and its own description keeps the team there', () => {
  const { repo } = mergedTeam(specOf('go-cli'));
  const ownKit = { source: 'git@github.com:Iskandarus/autopilot-kit.git', ref: 'v3' };
  const described = { ...forkSpec({ url: ownKit.source }).kit, ...ownKit };

  assertStops(repo, specOn(absentKit()), otherKit(DEFAULT_SOURCE));
  assertStops(repo, { ...specOf('go-cli'), kit: described }, `the kit at v3 of ${ownKit.source} cannot be read, and nothing was written: the source ${ownKit.source} does not exist or cannot be read`, noSuchSource());
});
