import { EDIT_BRANCH, TEAM_RECORD, git, runRead, shown } from '../support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { buildOn, proposeOn } from '../../build/described-kit/support.mjs';
import { kitOnMain } from '../../setup/copied-into/again/support.mjs';
import { FROM, TO, intoSpec } from '../../setup/copied-into/support.mjs';
import { LOCK } from '../../setup/named-kit/support.mjs';
import { removeTempFolders } from '../../support.mjs';

after(removeTempFolders);

const SETTINGS = '.claude/settings.json';
const CHECK = `bash ${TO}check.sh --all`;

test('TC-copied-into-again-01 an edit of a corrected answer after the copied kit is merged names the paths under its folder and touches no copied file', async () => {
  const { repo, kit } = await kitOnMain();

  const built = buildOn(repo, intoSpec(kit, { capabilities: { formCheck: { commands: [{ run: CHECK, held: `${FROM}check.sh` }] } } }));
  const proposed = proposeOn(repo);

  assert.equal(built.status, 0, built.stderr);
  assert.equal(proposed.status, 0, proposed.stderr);
  const { allow } = JSON.parse(shown(repo, EDIT_BRANCH, SETTINGS).toString('utf8')).permissions;
  assert.equal(allow.filter((entry) => entry === `Bash(${CHECK})`).length, 1, allow.join('\n'));
  assert.deepEqual(allow.filter((entry) => entry.includes(FROM)), []);
  const guide = shown(repo, EDIT_BRANCH, 'CLAUDE.md').toString('utf8');
  assert.ok(guide.split('\n').includes(`- The task list (\`${TO}tasks.md\`) - the open and the finished work.`), guide);
  assert.equal(git(['grep', '-l', '-F', FROM, EDIT_BRANCH], repo), `${EDIT_BRANCH}:${TEAM_RECORD}`);
  const changed = git(['diff', '--name-only', 'main', EDIT_BRANCH], repo).split('\n');
  assert.ok(changed.includes(SETTINGS), changed.join('\n'));
  assert.deepEqual(changed.filter((path) => path.startsWith('.claude/skills/') || path === LOCK), []);
  const read = runRead(repo);
  assert.equal(read.status, 0, read.stderr);
  assert.equal(JSON.parse(read.stdout).uncovered.includes('.claude/'), false, read.stdout);
});
