// The project whose kit the setup copied into .claude/skills/loop/ and the owner squash-merged into main.

import { intoKit, intoSpec } from '../support.mjs';
import { mergedTeam } from '../../../build/described-kit/support.mjs';
import { git } from '../../../support.mjs';
import { BRANCH, namedSetup } from '../../named-kit/support.mjs';
import { runSetup } from '../../support.mjs';

/** The merged team on the kit copied into its folder, after one run of the setup that opened pull request 1. */
export async function setUpTeam() {
  const kit = intoKit();
  const project = mergedTeam(intoSpec(kit));
  const fake = namedSetup();
  const run = await runSetup(project.repo, fake.env);
  if (run.status !== 0) throw new Error(`the setup failed: ${run.stderr}`);
  const pulls = fake.model().pulls.length;
  if (pulls !== 1) throw new Error(`the setup opened ${pulls} pull requests`);
  return { ...project, kit };
}

/** Squash-merges the kit's pull request into main, pushes main and deletes the branch. */
export function mergeKit({ repo }) {
  git(['merge', '-q', '--squash', BRANCH], repo);
  git(['commit', '-q', '-m', 'Copy the kit'], repo);
  git(['push', '-q', 'origin', 'main'], repo);
  git(['branch', '-q', '-D', BRANCH], repo);
}

/** The team of setUpTeam with its kit on main. */
export async function kitOnMain() {
  const team = await setUpTeam();
  mergeKit(team);
  return team;
}
