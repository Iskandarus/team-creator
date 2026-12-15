// What stops a team on a kit its spec describes before that kit is fetched: a state folder git tracks files in, and answers the default kit's loader refuses.

import { hides } from '../../../setup/kit-check/profile/state.mjs';
import { trackedFiles } from '../../git.mjs';
import { configOf } from '../../render/config.mjs';
import { kitOf } from '../../render/kit/value.mjs';
import { SpecError } from '../fields.mjs';

/** Stops with a SpecError when the project at `root` or the answers of `spec`, as `validSpec` gives it, leave no team to build on its described kit; a spec without a profile passes. */
export function refuseBeforeFetch(spec, root) {
  const profile = spec.kit?.profile;
  if (profile === undefined) return;
  const tracked = trackedFiles(root);
  const folder = profile.state.find((state) => tracked.some((path) => hides(state, path)));
  if (folder !== undefined) throw new SpecError(`git tracks files in ${folder}, which the profile names as the kit's state; nothing was written`);
  configOf(spec, kitOf(profile));
}
