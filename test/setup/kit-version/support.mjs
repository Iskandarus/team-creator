// A team of the go-cli spec built, proposed and merged on v15 of a stand-in of the owner's kit, and copies of its project for the edits and setups that follow.

import { cpSync } from 'node:fs';
import { join } from 'node:path';
import { git, projectWithOrigin, specOf, tempFolder } from '../../support.mjs';
import { PINNED_TAG, buildAt, describedTree, pinnedTree, proposeAt, versionDescription, versionedKit } from '../../build/kit-version/support.mjs';

export { OWNERS_KIT, addVersion, buildAt, describedTree, relayTree, versionDescription } from '../../build/kit-version/support.mjs';

/** The project of `repo` and `origin` merged with what `branch` holds, pushed. */
export function mergeBranch({ repo }, branch) {
  git(['merge', '-q', '--ff-only', branch], repo);
  git(['branch', '-q', '-D', branch], repo);
  git(['push', '-q', 'origin', 'main'], repo);
  return git(['rev-parse', 'main'], repo);
}

/** The stand-in with the pinned tag and v15, nothing of it marked, and the go-cli team built and proposed on its v15 and merged: `{kit, repo, origin, main, body}`, `body` the text of the team's pull request. */
export function teamOnVersion() {
  const kit = versionedKit({ [PINNED_TAG]: pinnedTree, v15: describedTree(versionDescription()) });
  const project = projectWithOrigin({ gitignore: '.claude/*\n' });
  const built = buildAt(project.repo, specOf('go-cli'), kit.url);
  if (built.status !== 0) throw new Error(`the build failed: ${built.stderr}`);
  const proposed = proposeAt(project.repo, kit.url);
  if (proposed.status !== 0) throw new Error(`the propose step failed: ${proposed.stderr}`);
  return { kit, ...project, main: mergeBranch(project, 'creator/build-team'), body: proposed.pulls[0].body };
}

/** A copy of the project of `team`, its creator folder with it, and an origin of its own. */
export function copyOf(team) {
  const folder = tempFolder('kit-version-copy-');
  const repo = join(folder, 'project');
  const origin = join(folder, 'origin.git');
  cpSync(team.repo, repo, { recursive: true });
  cpSync(team.origin, origin, { recursive: true });
  git(['remote', 'set-url', 'origin', origin], repo);
  return { ...team, repo, origin };
}
