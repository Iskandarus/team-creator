// The git folder of a project as a kit's own installer may change it: the refs, HEAD and the index, and the local settings no pull request carries, kept before the run to name and undo what it changed; and git's own environment that runs no hook and no file system monitor for every later git call of the setup.

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { keepRefs, refsBack } from './refs.mjs';
import { keepSettings, settingsBack } from './settings.mjs';

/** What a kit's installer may change in the git folder of `root`, kept before it runs. */
export const keepGitFolder = (root) => ({ ...keepRefs(root), settings: keepSettings(root) });

/** Puts the git folder of `root` back as `kept` holds it, the local settings first so the git calls of the refs read the project's own; answers the steps that failed. */
export const gitFolderBack = (root, kept, gitOk) => [...settingsBack(kept.settings), ...refsBack(root, kept, gitOk)];

/** Git's environment for the rest of the setup: `on()` points core.hooksPath at an empty folder and turns core.fsmonitor off for every git call after it, `off()` puts the environment back. */
export function quietGit() {
  let saved;
  let folder;
  const on = () => {
    if (saved !== undefined) return;
    folder = mkdtempSync(join(tmpdir(), 'creator-no-hooks-'));
    const count = Number(process.env.GIT_CONFIG_COUNT) || 0;
    const sent = {
      GIT_CONFIG_COUNT: String(count + 2),
      [`GIT_CONFIG_KEY_${count}`]: 'core.hooksPath',
      [`GIT_CONFIG_VALUE_${count}`]: folder,
      [`GIT_CONFIG_KEY_${count + 1}`]: 'core.fsmonitor',
      [`GIT_CONFIG_VALUE_${count + 1}`]: 'false',
    };
    saved = Object.keys(sent).map((name) => [name, process.env[name]]);
    Object.assign(process.env, sent);
  };
  const off = () => {
    if (saved === undefined) return;
    for (const [name, value] of saved) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    rmSync(folder, { recursive: true, force: true });
    saved = undefined;
  };
  return { on, off };
}
