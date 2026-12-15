import { COPIED, FROM, TO, intoKit, intoSpec } from './support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { mergedTeam } from '../../build/described-kit/support.mjs';
import { commonDir, git, removeTempFolders } from '../../support.mjs';
import { bytesAt, sha256 } from '../copied-kit/support.mjs';
import { BRANCH, LOCK, namedSetup } from '../named-kit/support.mjs';
import { lines, runSetup } from '../support.mjs';

after(removeTempFolders);

const TASKS = `${TO}tasks.md`;
const FILED = '- [ ] one\n- [ ] Read a CSV file and print its rows\n- [ ] Trim the cells\n- [ ] Describe the options in the README\n';

/** The mode git keeps `path` at on `ref` of `repo`. */
const modeAt = (repo, ref, path) => git(['ls-tree', ref, '--', path], repo).split(' ')[0];

test('TC-copy-into-folder-01 the setup copies each file of the kit from skill/loop/ into .claude/skills/loop/ at its mode, with a lock and a record of the project paths, and files the first tasks there', async () => {
  const kit = intoKit();
  const { repo } = mergedTeam(intoSpec(kit));

  const run = await runSetup(repo, namedSetup().env);

  assert.equal(run.status, 0, run.stderr);
  const changed = git(['diff', '--name-only', 'main', BRANCH], repo).split('\n').sort();
  assert.deepEqual(changed, [...COPIED, LOCK].sort());
  assert.deepEqual(changed.filter((path) => path.startsWith('skill/') || path === 'README.md'), []);
  const kitCommit = `${BRANCH}~1`;
  const kitBytes = COPIED.map((path) => bytesAt(kit.bare, kit.commit, `${FROM}${path.slice(TO.length)}`));
  for (const [index, path] of COPIED.entries()) assert.deepEqual(bytesAt(repo, kitCommit, path), kitBytes[index], path);
  assert.deepEqual([modeAt(repo, kitCommit, `${TO}loop.sh`), modeAt(repo, kitCommit, `${TO}check.sh`)], ['100755', '100644']);
  const lock = { source: kit.url, tag: null, commit: kit.commit, files: Object.fromEntries(COPIED.map((path, index) => [path, sha256(kitBytes[index])])) };
  assert.equal(String(bytesAt(repo, BRANCH, LOCK)), `${JSON.stringify(lock, null, 2)}\n`);
  const said = lines(run.stdout);
  assert.ok(said.includes(`Copied the kit at ${kit.commit} of ${kit.url}: ${COPIED.join(', ')}, with its lock ${LOCK}.`), run.stdout);
  assert.equal(git(['log', '-1', '--format=%s', BRANCH], repo), `File the first tasks in ${TASKS}`);
  assert.deepEqual(git(['diff', '--name-only', kitCommit, BRANCH], repo).split('\n'), [TASKS]);
  assert.equal(String(bytesAt(repo, BRANCH, TASKS)), FILED);
  assert.ok(said.includes(`Filed the 3 first tasks in ${TASKS} on ${BRANCH}, in the owner's order.`), run.stdout);
  const record = JSON.parse(readFileSync(join(commonDir(repo), 'autopilot', 'creator', 'setup-result.json'), 'utf8'));
  assert.deepEqual(record.kit.files, COPIED);
});
