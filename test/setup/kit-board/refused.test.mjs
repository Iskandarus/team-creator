import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { MERGES, absentKit, buildOn, forkSpec, specOn } from '../../build/described-kit/support.mjs';
import { branchesOf, projectWithOrigin, removeTempFolders, specOf } from '../../support.mjs';
import { hasCreatorFolder, statusOf } from '../kit-check/named-kit.mjs';
import { noSuchSource } from '../kit-profile/support.mjs';
import { assertNothingWritten, nameKitInSpecCopy, namedSetup } from '../named-kit/support.mjs';
import { lines, mergedProject, runSetup } from '../support.mjs';

after(removeTempFolders);

const LOADER = 'scripts/autopilot/config/load.mjs';
const FORM = 'scripts/check-repo-form.mjs';
const LINE = 'team spec: kit.profile.capabilities.config names the loader of the default kit, which reads the number of its board, and the kit has no board.';

/** The loop spec on a kit that is not there, copying the default loader and form check beside its own files, with the answers that loader asks for. */
function loopWithLoader() {
  const { service, worktrees } = specOf('go-cli');
  const capabilities = { config: { files: [LOADER] }, formCheck: { commands: [{ run: `node ${FORM}`, held: FORM }] } };
  return { ...specOn(absentKit(), { install: { way: 'copy', files: ['loop.sh', 'tasks.md', LOADER, FORM] }, capabilities }), service, worktrees };
}

const NO_BOARD = [
  ['the shipped profile at a fork tag v3 with board lacked', () => forkSpec({ url: noSuchSource() }, { board: 'lacks' })],
  ['the loop profile copying the loader and the form check', loopWithLoader],
];

/** The go-cli spec with the questions in the chat, which every kit of the examples can take. */
function chatSpec() {
  const spec = specOf('go-cli');
  return { ...spec, owner: { ...spec.owner, channel: 'chat', merges: MERGES } };
}

for (const [name, specWith] of NO_BOARD) {
  test(`TC-kit-board-setup-05 a profile with the default loader and no board is refused by the build and the setup before anything is fetched or written: ${name}`, async () => {
    const { repo } = projectWithOrigin();

    const built = buildOn(repo, specWith());

    assert.deepEqual([built.status, built.stdout, built.stderr], [1, '', `${LINE}\n`]);
    assert.deepEqual(branchesOf(repo), ['main']);
    assert.deepEqual([statusOf(repo), hasCreatorFolder(repo), built.left], ['', false, []]);

    const project = mergedProject(chatSpec());
    nameKitInSpecCopy(project.repo, specWith().kit);
    const fake = namedSetup();

    const setup = await runSetup(project.repo, fake.env);

    assert.equal(setup.status, 1, setup.stdout + setup.stderr);
    assert.equal(lines(setup.stderr).at(-1), LINE);
    assertNothingWritten(project, fake);
  });
}
