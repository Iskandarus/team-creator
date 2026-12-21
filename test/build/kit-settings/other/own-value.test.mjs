import { CONFIG, RECORD, TEAM, TEMPO, atOnce, buildAt, kitWith, newProject, specAnswering } from './support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { removeTempFolders, sectionOf } from '../../../support.mjs';
import { forkKit } from '../../../setup/kit-check/named-kit.mjs';
import { proposedTeam } from '../support.mjs';

after(removeTempFolders);

const OWN_NUMBER = '5 when the file names none';

let made;

/** The stand-in whose v15 gives tasks.atOnce the kit's own number 5 beside pace.tempo, made once. */
const kitOfFive = () => (made ??= kitWith((own) => own.settings.push(atOnce(5))));

/** The configuration, the record and team.md of the team of `spec` built on v15 of the stand-in. */
function builtOn(spec) {
  const kit = kitOfFive();
  const { repo } = newProject();
  const built = buildAt(repo, spec, kit.url);
  assert.equal(built.status, 0, built.stderr);
  const read = (path) => readFileSync(join(repo, path), 'utf8');
  return { config: JSON.parse(read(CONFIG)), record: JSON.parse(read(RECORD)), team: read(TEAM) };
}

test("TC-kit-new-settings-02 answers equal to the version's own values are recorded and not written, and team.md names the version's number", () => {
  const { config, record, team } = builtOn(specAnswering({ [TEMPO]: 'steady' }, { tasks: { atOnce: 5 } }));

  assert.equal(Object.hasOwn(config, 'tasks'), false);
  assert.equal(Object.hasOwn(config, 'pace'), false);
  assert.deepEqual(record.spec.tasks, { atOnce: 5 });
  assert.deepEqual(record.spec.otherSettings, { [TEMPO]: 'steady' });
  assert.ok(sectionOf(team, 'Worktrees and parallel work').includes(OWN_NUMBER), team);
});

test("TC-kit-new-settings-02 an answer other than the version's own number is written", () => {
  const { config, team } = builtOn(specAnswering(undefined, { tasks: { atOnce: 3 } }));

  assert.deepEqual(config.tasks, { atOnce: 3 });
  assert.ok(sectionOf(team, 'Worktrees and parallel work').includes(OWN_NUMBER), team);
});

test('TC-kit-new-settings-02 on a fork without a description the answer 3 is written, as today', () => {
  const { url } = forkKit();

  const { texts } = proposedTeam(specAnswering(undefined, { kit: { source: url, ref: 'v3' }, tasks: { atOnce: 3 } }));

  assert.deepEqual(JSON.parse(texts.get(CONFIG)).tasks, { atOnce: 3 });
});
