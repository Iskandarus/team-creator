import { removeTempFolders } from '../../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { CHOSEN, CONFIG, RECORD, TEAM, specWith } from '../../build/kit-settings/support.mjs';
import { changedOn } from '../../build/described-kit/support.mjs';
import { EDIT_BRANCH, buildAndPropose, git, mergedProject, recordAt, sectionText, shown } from '../support.mjs';

after(removeTempFolders);

const limited = (atOnce) => specWith({ tasks: { atOnce } });

function edited(repo, spec) {
  const { built, proposed, pulls } = buildAndPropose(repo, spec);
  assert.equal(built.status, 0, built.stderr);
  assert.equal(proposed.status, 0, proposed.stderr);
  return { changed: changedOn(repo, EDIT_BRANCH), body: pulls()[0].body };
}

function mergeEdit(repo) {
  git(['merge', '-q', '--ff-only', EDIT_BRANCH], repo);
  git(['branch', '-q', '-D', EDIT_BRANCH], repo);
  git(['push', '-q', 'origin', 'main'], repo);
}

test("TC-tasks-at-once-05 an edit changes the limit in three files, and an edit back to the kit's number gives the first configuration", () => {
  const { repo } = mergedProject(specWith());
  const first = shown(repo, 'main', CONFIG);

  const raised = edited(repo, limited(5));
  assert.deepEqual(raised.changed, [RECORD, CONFIG, TEAM]);
  assert.deepEqual(JSON.parse(shown(repo, EDIT_BRANCH, CONFIG)).tasks, { atOnce: 5 });
  assert.ok(sectionText(raised.body, CHOSEN).includes('- Tasks at once: at most 5 (`tasks.atOnce`'));
  mergeEdit(repo);

  edited(repo, limited(3));
  assert.deepEqual(shown(repo, EDIT_BRANCH, CONFIG), first);
  assert.deepEqual(recordAt(repo, EDIT_BRANCH).spec.tasks, { atOnce: 3 });
});

test('TC-tasks-at-once-05 a configuration the project changed stays, and the pull request says the limit is not applied', () => {
  const { repo } = mergedProject(specWith());
  const file = join(repo, CONFIG);
  writeFileSync(file, `${JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), tasks: { atOnce: 4 } }, null, 2)}\n`);
  git(['commit', '-q', '-am', 'Run four tasks at once'], repo);
  const kept = shown(repo, 'main', CONFIG);

  const { body } = edited(repo, limited(5));

  assert.deepEqual(shown(repo, EDIT_BRANCH, CONFIG), kept);
  assert.ok(body.includes('\n  - `tasks`: `{"atOnce":5}`\n'), body);
  assert.deepEqual(sectionText(body, CHOSEN).split('\n').filter(Boolean).slice(1), ["- The project's own autopilot.config.json is kept, so these are not applied: tasks.atOnce: 5."]);
});

test('an edit of a team whose configuration the project removed says the limit is not applied', () => {
  const { repo } = mergedProject(specWith());
  git(['rm', '-q', CONFIG], repo);
  git(['commit', '-q', '-m', 'Take the configuration out'], repo);

  const { body } = edited(repo, limited(5));

  assert.deepEqual(sectionText(body, CHOSEN).split('\n').filter(Boolean).slice(1), ['- The project removed autopilot.config.json, so these are not applied: tasks.atOnce: 5.']);
});
