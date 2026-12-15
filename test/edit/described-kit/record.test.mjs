import { TEAM_RECORD, recordAt, runRead, specOf } from '../support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { buildOn, commitFiles, forkSpec, mergedTeam, proposeOn, specOn } from '../../build/described-kit/support.mjs';
import { statusOf } from '../../setup/kit-check/named-kit.mjs';
import { loopKit } from '../../setup/kit-profile/support.mjs';
import { removeTempFolders } from '../../support.mjs';

after(removeTempFolders);

const ROLES = { core: ['cmd/', 'internal/'], docs: ['docs/'] };
const NO_SOURCE = 'the team on main runs on a kit whose source its record does not give, and an edit does not move it to another one; nothing was written\n';
const LOADER = { files: ['scripts/autopilot/config/load.mjs'] };

/** Commits the record of `repo` with `change` over it on main. */
const changeRecord = (repo, change) => commitFiles(repo, { [TEAM_RECORD]: `${JSON.stringify(change(recordAt(repo, 'main')), null, 2)}\n` }, 'Change the record');

const withProfile = (change) => ({ spec, ...record }) => ({ ...record, spec: { ...spec, kit: { ...spec.kit, profile: change(spec.kit.profile) } } });
const withoutSpec = ({ spec, ...record }) => record;

function membersRead(repo) {
  const run = runRead(repo);
  assert.equal(run.status, 0, run.stderr);
  const { roles, testers, uncovered } = JSON.parse(run.stdout);
  return { roles, testers, uncovered };
}

test('TC-described-kit-13 a recorded profile that no longer fits its reader leaves the roles in the read step, and the team can be edited', () => {
  const spec = specOn(loopKit());
  const { repo } = mergedTeam(spec);
  changeRecord(repo, withProfile((profile) => ({ ...profile, later: 'a field of another version' })));

  const read = membersRead(repo);
  const built = buildOn(repo, spec);
  const proposed = proposeOn(repo);

  assert.deepEqual(read, { roles: ROLES, testers: [], uncovered: ['src/'] });
  assert.deepEqual([built.status, proposed.status], [0, 0], `${built.stderr}${proposed.stderr}`);
});

test('a team whose recorded profile names the default loader is read from the record when the project has no configuration', () => {
  const { repo } = mergedTeam(specOn(loopKit()));
  changeRecord(repo, withProfile((profile) => ({ ...profile, capabilities: { ...profile.capabilities, config: LOADER } })));

  assert.deepEqual(membersRead(repo).roles, ROLES);
});

test('TC-described-kit-13 a record without a spec gives no source of a kit, so no edit on a described kit follows', () => {
  const spec = specOn(loopKit());
  const { repo } = mergedTeam(spec);
  changeRecord(repo, withoutSpec);
  const ownersKit = forkSpec({ url: 'https://github.com/Iskandarus/autopilot-kit.git' });

  for (const described of [spec, ownersKit]) {
    const run = buildOn(repo, described);
    assert.deepEqual([run.status, run.stdout, run.stderr, statusOf(repo)], [1, '', NO_SOURCE, '']);
  }
});

test('an edit without a profile on a record without a spec goes on', () => {
  const { repo } = mergedTeam(specOf('go-cli'));
  changeRecord(repo, withoutSpec);

  const run = buildOn(repo, specOf('go-cli'));

  assert.equal(run.status, 0, run.stderr);
});
