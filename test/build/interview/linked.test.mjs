import { tempFolder, removeTempFolders } from '../../support.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { symlinkSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { CLONE } from '../../support.mjs';

after(removeTempFolders);

const COMMANDS = ['build/interview/next.mjs', 'setup/kit-check/settings/list.mjs', 'setup/kit-check/describe.mjs', 'setup/kit-check/browse.mjs', 'setup/kit-check/check.mjs'];

test('the commands of the interview answer when the creator is reached through a link, as an installed skill is', () => {
  const link = join(tempFolder('interview-link-'), 'autopilot-creator');
  symlinkSync(CLONE, link, process.platform === 'win32' ? 'junction' : 'dir');
  try {
    for (const command of COMMANDS) {
      const { status, stderr } = spawnSync(process.execPath, [join(link, command), '--no-such-flag'], { encoding: 'utf8' });
      assert.equal(status, 2, command);
      assert.ok(stderr.startsWith(`usage: node ${command}`), `${command}: ${stderr}`);
    }
  } finally {
    unlinkSync(link);
  }
});
