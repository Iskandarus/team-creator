import { removeTempFolders } from '../../../support.mjs';
import { CHANGED, assertStopped, keptIn, noFound, ownedProject, ownersState } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { GO, installing } from '../../command-kit/instructions/support.mjs';
import { ENV_LOCAL, RUN } from '../../command-kit/support.mjs';
import { runSetup } from '../../support.mjs';
import { NOTES, REMOVED } from '../support.mjs';

after(removeTempFolders);

const CASES = [
  ['(a) a flagged file', NOTES, CHANGED(NOTES)],
  ['(b) an ignored file', ENV_LOCAL, `the kit's installer ${RUN} changed ${ENV_LOCAL}, which the project ignores and had before it ran; the setup put back what the project had there and takes no such file${REMOVED}`],
];

for (const [name, path, line] of CASES) {
  test(`TC-flagged-bytes-copy-03 a kit's own installer that changes only the mode of a file of the owner stops the setup, which puts the mode back: ${name}`, async () => {
    const { repo } = ownedProject();
    const before = ownersState(repo);

    const run = await runSetup(repo, installing({ KIT_INSTALL_READ_ONLY: [path] }).env, GO);

    assertStopped(run, line);
    noFound(repo);
    assert.deepEqual(ownersState(repo), before);
    assert.deepEqual(keptIn(repo), []);
  });
}
