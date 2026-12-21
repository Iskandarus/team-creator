// Reads the kit a team spec names: its source, a tag or a commit, and the profile that describes it; a field that does not fit is named and never its value.

import { ProfileError, validProfile } from '../../../setup/kit-check/profile/format.mjs';
import { shippedProfile } from '../../../setup/kit-check/profile/shipped.mjs';
import { SpecError, object, refuse } from '../fields.mjs';
import { commitHash, gitAddress, tagName } from './address.mjs';

const gives = (kit, field) => kit !== null && typeof kit === 'object' && Object.hasOwn(kit, field);

/** Whether the raw `kit` of a spec gives a profile, of whatever shape. */
export const givesProfile = (kit) => gives(kit, 'profile');

/** Whether the raw `kit` of a spec has a field only a described kit may have. */
export const isDescribed = (kit) => givesProfile(kit) || gives(kit, 'commit');

function profileOf(raw) {
  try {
    return validProfile(raw);
  } catch (error) {
    if (error instanceof ProfileError) throw new SpecError(error.message);
    throw error;
  }
}

function describedProfile(raw, { source, ref, commit }) {
  const profile = profileOf(raw);
  if (profile.source !== source) refuse('kit.profile.source', 'is not kit.source');
  if (profile.pin.tag !== ref || profile.pin.commit !== commit) refuse('kit.profile.pin', 'is not the ref or the commit of kit');
  return profile;
}

/** The kit of the spec as `{source, ref}`, with a profile as `{source, ref or commit, profile}`, or null when the spec names none and the team takes the owner's kit. */
export function specKit(value) {
  if (value === undefined) return null;
  object(value, 'kit', ['source', 'ref', 'commit', 'profile'], ['source']);
  const { ref, commit } = value;
  if (ref === undefined && commit === undefined) refuse('kit.ref', 'is missing');
  if (ref !== undefined && commit !== undefined) refuse('kit', 'must name a ref or a commit, and only one of them');
  const source = gitAddress(value.source, 'kit.source');
  const pin = commit === undefined ? { ref: tagName(ref, 'kit.ref') } : { commit: commitHash(commit, 'kit.commit') };
  if (givesProfile(value)) return { source, ...pin, profile: describedProfile(value.profile, { source, ...pin }) };
  if (commit !== undefined) refuse('kit.commit', 'needs kit.profile: a kit without one is checked at a tag');
  return { source, ...pin };
}

/** The profile a raw spec gives for its kit, the shipped one for a spec that gives none; one that does not fit stops with a SpecError. */
export const profileIn = (spec) => (givesProfile(spec?.kit) ? profileOf(spec.kit.profile) : shippedProfile());

/** The profile the build of `spec` wrote the team by, kept in its `build` result, else the one the spec gives. */
export const builtProfile = (spec, build) => (build?.kitProfile !== null && typeof build?.kitProfile === 'object' ? build.kitProfile : profileIn(spec));

/** The same, with null for a profile that does not fit, whose line the reader of the spec gives. */
export function readableProfile(spec) {
  try {
    return profileIn(spec);
  } catch (error) {
    if (error instanceof SpecError) return null;
    throw error;
  }
}
