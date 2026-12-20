import { lineOf, runDescribe } from '../kit-profile/support.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { steps } from '../../../.kit/kit/scripts/autopilot/skill.mjs';
import { validConfig } from '../../../.kit/kit/scripts/autopilot/config/load.mjs';
import { BOARD_TO_COME, withBoard } from '../../../build/render/config.mjs';
import { teamFiles } from '../../../build/render/files.mjs';
import { validSpec } from '../../../build/spec/validate.mjs';
import { SPECS, recordedHashes, teamHashes } from '../../build/kit-profile/default-team.mjs';
import { CLONE, KIT, removeTempFolders } from '../../support.mjs';
import { PINNED_TAG, fakeKit } from '../kit-check/support.mjs';

after(removeTempFolders);

const CONFIG = 'autopilot.config.json';
const KIT_PATH = /(?<![\w./-])(?:scripts|\.claude\/(?:skills|rules)|\.githooks)\/[\w./-]*/g;
const OF_THE_SERVICE = 'scripts/add-project/';

const readJson = (path) => JSON.parse(readFileSync(join(CLONE, path), 'utf8'));
const pinned = readJson('scripts/kit/kit.json');

/** Every match of `pattern` in the files of every team, as `<spec> <file> <match>`, with the match and the raw spec and files of its team. */
const named = (pattern) => SPECS.flatMap((path) => {
  const spec = readJson(path);
  const team = teamFiles(validSpec(spec), { aside: true });
  return [...team].flatMap(([file, text]) => [...text.matchAll(pattern)].map((match) => ({ where: `${path} ${file} ${match[0]}`, match, spec, team })));
});

const unheld = (found, held) => {
  assert.ok(found.length > 0);
  return [...new Set(found.filter((one) => !held(one)).map(({ where }) => where))];
};

test('TC-kit-pin-v14-01 the pin and the shipped profile name v14.1 of the same source, and the tag an update starts from stays v1', () => {
  const { source, pin } = readJson('setup/kit-check/profile/autopilot-kit.json');

  assert.deepEqual([pinned.tag, pinned.oldTag], ['v14.1', 'v1']);
  assert.deepEqual({ source, pin }, { source: pinned.source, pin: { tag: 'v14.1' } });
});

test('TC-kit-pin-v14-01 the pinned kit holds every capability the shipped profile names, the checks in the cloud among them', () => {
  const kit = fakeKit(PINNED_TAG);

  const run = runDescribe([], kit.url);

  assert.equal(run.status, 0, run.stdout + run.stderr);
  const { has } = JSON.parse(run.stdout);
  assert.equal(run.stdout, lineOf({ ok: true, source: pinned.source, pin: { tag: PINNED_TAG }, commit: kit.commit, has, lacks: [], beyond: [] }));
  assert.ok(has.includes('cloudChecks'), run.stdout);
});

test('TC-kit-pin-v14-01 the files of the model specs and the recorded runs keep their recorded hashes', () => {
  assert.deepEqual([SPECS.filter((path) => path.startsWith('specs/')).length, SPECS.filter((path) => path.startsWith('runs/')).length], [4, 5]);
  assert.deepEqual(teamHashes(), recordedHashes());
});

test('TC-kit-pin-v14-01 every step, kit file and configuration field those files name is one the pinned kit has', () => {
  assert.deepEqual(unheld(named(/skill\.mjs ([a-z][a-z-]*)/g), ({ match }) => match[1] in steps), []);
  assert.deepEqual(unheld(named(KIT_PATH), ({ match: [path], spec, team }) => path === OF_THE_SERVICE || team.has(path) || JSON.stringify(spec).includes(path) || existsSync(join(KIT, path))), []);

  assert.deepEqual(unheld(named(/`([A-Za-z]+)` (?:of|in) `autopilot\.config\.json`/g), ({ match, team }) => match[1] in validConfig(withBoard(JSON.parse(team.get(CONFIG)), BOARD_TO_COME))), []);
});
