import { BUILD_BRANCH, CONFIG, TEMPO, buildAt, chosenIn, kitWith, listedOn, newProject, proposeAt, specAnswering, tempo } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { removeTempFolders } from '../../../support.mjs';
import { recordAt, shown } from '../../../edit/support.mjs';
import { mergeBranch } from '../../../setup/kit-version/support.mjs';
import { namedSetup, onBranch } from '../../../setup/named-kit/support.mjs';
import { runSetup } from '../../../setup/support.mjs';

after(removeTempFolders);

const LINE = '- `pace.tempo`: `"fast"` (`autopilot.config.json`); the kit\'s own value is `"steady"`.';

test('TC-kit-new-settings-01 a setting the kit describes and the creator has no row for is listed with its question, written, said and set up', async () => {
  const kit = kitWith();
  const project = newProject();
  const { repo } = project;
  const { question, choices, default: standard, kind } = tempo();

  const listed = listedOn(repo, kit.url);
  assert.equal(listed.status, 0, JSON.stringify(listed.answer));
  assert.ok(listed.answer.settings.includes(TEMPO), JSON.stringify(listed.answer));
  assert.deepEqual(listed.answer.questions.find(({ field }) => field === TEMPO), { field: TEMPO, kind, default: standard, question, choices });

  const built = buildAt(repo, specAnswering({ [TEMPO]: 'fast' }), kit.url);
  assert.equal(built.status, 0, built.stderr);
  const proposed = proposeAt(repo, kit.url);
  assert.equal(proposed.status, 0, proposed.stderr);
  assert.equal(JSON.parse(proposed.stdout.split('\n')[0]).form, 'clean');
  assert.deepEqual(JSON.parse(shown(repo, BUILD_BRANCH, CONFIG)).pace, { tempo: 'fast' });
  assert.deepEqual(recordAt(repo, BUILD_BRANCH).spec.otherSettings, { [TEMPO]: 'fast' });
  assert.ok(chosenIn(proposed.pulls[0].body).includes(LINE), proposed.pulls[0].body);

  mergeBranch(project, BUILD_BRANCH);
  const fake = namedSetup({ standIn: kit.url });
  const setUp = await runSetup(repo, fake.env);

  assert.equal(setUp.status, 0, setUp.stdout + setUp.stderr);
  assert.deepEqual(JSON.parse(onBranch(repo, CONFIG)).pace, { tempo: 'fast' });
});
