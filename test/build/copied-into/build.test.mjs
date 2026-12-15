import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { buildOn, goProject, proposeOn } from '../described-kit/support.mjs';
import { under } from '../kit-profile/proposal/support.mjs';
import { git, removeTempFolders } from '../../support.mjs';
import { TO, intoKit, intoSpec } from '../../setup/copied-into/support.mjs';

after(removeTempFolders);

const BRANCH = 'creator/build-team';
const TEAM_RECORD = '.claude/autopilot-team.lock.json';
const KIT_PATH = 'skill/loop/';

/** The build and the propose step of the INTO spec on `kit` with `changes` on a Go project, held to passing; answers the project, the settings on the branch and the lines of the pull request. */
function builtOn(kit, changes) {
  const { repo } = goProject();
  const built = buildOn(repo, intoSpec(kit, changes));
  const proposed = proposeOn(repo);

  assert.equal(built.status, 0, built.stderr);
  assert.equal(proposed.status, 0, proposed.stderr);
  const settings = JSON.parse(git(['show', `${BRANCH}:.claude/settings.json`], repo));
  return { repo, allow: settings.permissions.allow, lines: proposed.pulls[0].body.split('\n') };
}

test('TC-copy-into-folder-02 the team names the files of a kit copied into .claude/skills/loop/ by their paths in the project', () => {
  const { repo, allow } = builtOn(intoKit());

  assert.deepEqual(allow.filter((entry) => entry === `Bash(bash ${TO}check.sh)`), [`Bash(bash ${TO}check.sh)`]);
  const claude = git(['show', `${BRANCH}:CLAUDE.md`], repo).split('\n');
  assert.ok(claude.includes(`- The task list (\`${TO}tasks.md\`) - the open and the finished work.`), claude.join('\n'));
  const holding = git(['grep', '-l', '-F', KIT_PATH, BRANCH], repo).split('\n').map((line) => line.slice(BRANCH.length + 1));
  assert.deepEqual(holding, [TEAM_RECORD]);
});

for (const run of [`bash ${KIT_PATH}check.sh`, `./${KIT_PATH}check.sh`]) {
  test(`TC-copy-into-folder-02 a form check run by the path of the file in the kit is not allowed by the settings: ${run}`, () => {
    const formCheck = { commands: [{ run, held: `${KIT_PATH}check.sh` }] };

    const { allow, lines } = builtOn(intoKit(), { capabilities: { formCheck } });

    assert.deepEqual(allow.filter((entry) => entry.includes(KIT_PATH)), []);
    assert.ok(under(lines, '### The kit').includes(`- The settings do not allow \`${run}\` by themselves: an agent asks before it runs it.`), lines.join('\n'));
  });
}
