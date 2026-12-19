// The switch of the project from the setup branch back to the branch the setup started on.

import { tryGit } from '../../build/git.mjs';
import { detailLines } from '../state.mjs';
import { flaggedBack, freedToSwitch } from './command/tracked/flagged.mjs';
import { clearedFlagsOn } from './command/tracked/flags.mjs';

/** The git arguments that switch to `base` from the setup branch, a mode on disk that differs from the commit's taken for no change. */
export const switchTo = (base) => ['-c', 'core.fileMode=false', 'switch', '-q', base];

/** Switches the project at `root` back to `base` once the kit is committed, the files `flagged` holds that the commit changed freed of assume-unchanged for the switch alone and put back as held after it, since the switch writes them anew; answers the steps that failed, the switch with git's reason, and `listed`, the paths they name in short. */
export function switchedBack(root, base, flagged) {
  const gitOk = (args, input) => tryGit(args, root, input).ok;
  const listed = [];
  const { failed, freed } = freedToSwitch(root, flagged, base, gitOk, listed);
  const switched = tryGit(switchTo(base), root);
  if (!switched.ok) failed.push(`switch back to ${base}: ${detailLines(switched.stderr)}`);
  failed.push(...flaggedBack(root, flagged, freed), ...clearedFlagsOn(root, flagged, gitOk, listed));
  return { failed, listed };
}
