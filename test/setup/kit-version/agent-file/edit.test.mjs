import { BRANCH, KIT_AGENT, agentKitTeams, buildAt, copyOf, mergeBranch, recordAt } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { git, removeTempFolders, specOf } from '../../../support.mjs';
import { proposeAt } from '../../../build/kit-version/support.mjs';
import { EDIT_BRANCH, editSpec, runRead } from '../../../edit/support.mjs';
import { namedSetup } from '../../named-kit/support.mjs';
import { runSetup } from '../../support.mjs';

after(removeTempFolders);

let made;

/** The stand-in whose v16 ships the kit's agent file and the go-cli team built on v16, made once. */
const teams = () => (made ??= agentKitTeams({ on16: true }));

/** A copy of the team on v16 set up and its kit pull request merged into main. */
async function setUpAndMerged() {
  const { kit, on16 } = teams();
  const project = copyOf(on16);
  const setup = await runSetup(project.repo, namedSetup({ standIn: kit.url }).env);
  assert.equal(setup.status, 0, setup.stdout + setup.stderr);
  mergeBranch(project, BRANCH);
  assert.ok(git(['ls-files', '--', KIT_AGENT], project.repo).length > 0, 'the kit pull request holds its agent file');
  return { kit, project };
}

/** Removes the kit's agent file from main, as an owner's commit would. */
function ownerDeletes(repo) {
  git(['rm', '-q', '--', KIT_AGENT], repo);
  git(['commit', '-q', '-m', 'Drop the agent of the kit'], repo);
  git(['push', '-q', 'origin', 'main'], repo);
}

const withoutDocs = () => {
  const { docs, ...roles } = specOf('go-cli').roles;
  return { ...specOf('go-cli'), roles };
};

const EDITS = {
  '(a) the edit adds the role web on web/': { spec: editSpec },
  '(b) the edit drops the role docs': { spec: withoutDocs },
  "(c) the owner deleted the kit's agent file on main before the edit": { spec: editSpec, before: ownerDeletes },
};

for (const [example, { spec, before = () => {} }] of Object.entries(EDITS)) {
  test(`TC-kit-agent-file-05 an edit of a team on v16 never touches the kit's agent file, and the read does not name it: ${example}`, async () => {
    const { kit, project } = await setUpAndMerged();
    before(project.repo);

    const built = buildAt(project.repo, spec(), kit.url);
    const proposed = proposeAt(project.repo, kit.url);
    const read = runRead(project.repo);

    assert.equal(built.status, 0, built.stderr);
    assert.equal(proposed.status, 0, proposed.stderr);
    assert.equal(git(['diff', '--name-only', 'main', EDIT_BRANCH], project.repo).split('\n').includes(KIT_AGENT), false);
    assert.equal(Object.hasOwn(recordAt(project.repo, EDIT_BRANCH).files, KIT_AGENT), false);
    assert.equal(read.status, 0, read.stderr);
    const team = JSON.parse(read.stdout);
    for (const list of [team.edited.map(({ path }) => path), team.removed, team.unchanged]) assert.equal(list.includes(KIT_AGENT), false, read.stdout);
    assert.equal(Object.hasOwn(team.roles, 'autopilot-read-only'), false);
    assert.equal(team.testers.includes('autopilot-read-only'), false);
  });
}
