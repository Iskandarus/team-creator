// What stops a team on a kit its spec describes before that kit is fetched, or on one that describes itself once it is read: a state folder git tracks files in, answers the default kit's loader refuses, and for a kit's own description the rules a profile of a spec must fit.

import { hides } from '../../../setup/kit-check/profile/state.mjs';
import { trackedFiles } from '../../git.mjs';
import { configOf } from '../../render/config.mjs';
import { kitOf } from '../../render/kit/value.mjs';
import { kitSeeds } from '../../../setup/kit-check/named.mjs';
import { asInstalled } from '../../../setup/kit-check/settings/held.mjs';
import { SpecError } from '../fields.mjs';
import { refuseMisfit } from '../kit/fit.mjs';
import { refuseShippedAgents } from './kit-agents.mjs';

const PROFILE_FIELD = 'team spec: kit.profile.';

function refuseTrackedState(state, root, whose) {
  const tracked = trackedFiles(root);
  const folder = state.find((each) => tracked.some((path) => hides(each, path)));
  if (folder !== undefined) throw new SpecError(`git tracks files in ${folder}, which ${whose} names as the kit's state; nothing was written`);
}

/** Stops with a SpecError when the project at `root` or the answers of `spec`, as `validSpec` gives it, leave no team to build on its described kit; a spec without a profile passes. */
export function refuseBeforeFetch(spec, root) {
  const profile = spec.kit?.profile;
  if (profile === undefined) return;
  refuseTrackedState(profile.state, root, 'the profile');
  configOf(spec, kitOf(profile));
}

/** Stops with a SpecError when the project at `root` or `spec` leave no team to build on the kit at `version`, `{source, tag}`, by the `profile` its own description gives, before any write. */
export function refuseByDescription(spec, root, profile, { source, tag }) {
  refuseTrackedState(profile.state, root, 'its own description');
  try {
    configOf(spec, kitOf(profile));
    refuseMisfit(profile, profile, spec);
  } catch (error) {
    if (!(error instanceof SpecError) || !error.message.startsWith(PROFILE_FIELD)) throw error;
    throw new SpecError(`the kit at ${tag} of ${source} does not fit this team by its own description, and nothing was written: kit description: ${error.message.slice(PROFILE_FIELD.length)}`);
  }
}

/** The kit of `spec` read, its profile without the tier of a role when the kit installed in the project does not read one, with the refusals of a kit's own description and of a member whose agent file the kit ships run on it before any write. */
export function readKitOf(spec, root, settings, version) {
  const read = kitSeeds(spec.kit, settings, version);
  if (read.by === 'kit') refuseByDescription(spec, root, read.profile, read.version);
  refuseShippedAgents(spec, read.ships, read.version ?? { source: spec.kit?.source, tag: spec.kit?.ref ?? read.profile.pin.tag ?? read.profile.pin.commit });
  return { ...read, profile: asInstalled(read.profile, root) };
}

/** What the answer of a build or an edit says of the version of its kit: the version read, and what of its own description this creator left out. */
export const versionAnswer = ({ version, leftOut = [] }) => ({ ...(version === undefined ? {} : { kit: version }), ...(leftOut.length === 0 ? {} : { kitLeftOut: leftOut }) });
