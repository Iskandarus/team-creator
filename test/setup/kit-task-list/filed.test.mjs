import { FILED_LINE, LOCK_SENTENCE, TASK_LINE, assertSecondRunChangesNothing, entrySpec, subjectsOn } from './support.mjs';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { after, test } from 'node:test';
import { mergedTeam } from '../../build/described-kit/support.mjs';
import { git, removeTempFolders } from '../../support.mjs';
import { bytesAt, sha256 } from '../copied-kit/support.mjs';
import { loopKit } from '../kit-profile/support.mjs';
import { BRANCH, LOCK, namedSetup } from '../named-kit/support.mjs';
import { ghCalls, lines, runSetup } from '../support.mjs';

after(removeTempFolders);

const FILED = '- [ ] one\n- [ ] Read a CSV file and print its rows\n- [ ] Trim the cells\n- [ ] Describe the options in the README\n';

test('TC-kit-task-list-setup-01 the first tasks are appended to the task list of the kit by its entry line in a commit of their own, and a second run changes nothing', async () => {
  const kit = loopKit();
  const project = mergedTeam(entrySpec(kit));
  const { repo } = project;
  const fake = namedSetup();

  const run = await runSetup(repo, fake.env);

  assert.equal(run.status, 0, run.stderr);
  assert.equal(git(['rev-list', '--count', `main..${BRANCH}`], repo), '2');
  assert.deepEqual(subjectsOn(repo), [`Install the kit at ${kit.commit.slice(0, 12)} with its lock`, 'File the first tasks in tasks.md']);
  assert.deepEqual(git(['diff', '--name-only', `${BRANCH}~1`, BRANCH], repo).split('\n'), ['tasks.md']);
  assert.equal(String(bytesAt(repo, BRANCH, 'tasks.md')), FILED);
  const lock = bytesAt(repo, BRANCH, LOCK);
  assert.deepEqual(lock, bytesAt(repo, `${BRANCH}~1`, LOCK));
  assert.equal(JSON.parse(String(lock)).files['tasks.md'], sha256('- [ ] one\n'));
  const said = lines(run.stdout);
  assert.ok(said.includes(FILED_LINE), run.stdout);
  assert.equal(said.includes(TASK_LINE), false, run.stdout);
  const calls = ghCalls(fake.log);
  assert.equal(calls.length, 1, calls.join('\n'));
  assert.match(calls[0], /^pr create --base main --head creator\/setup-kit /);
  const { body } = fake.model().pulls[0];
  assert.ok(body.includes(LOCK_SENTENCE), body);

  rmSync(kit.bare, { recursive: true, force: true });
  await assertSecondRunChangesNothing(project, fake);
  git(['merge', '-q', '--ff-only', BRANCH], repo);
  git(['push', '-q', 'origin', 'main'], repo);
  await assertSecondRunChangesNothing(project, fake);
});
