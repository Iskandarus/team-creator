// The version of a kit named by its tag that the setup installs: the one the team's record names, at the commit the team was written for, or another one the spec or --from and --ref name, taken only when it holds everything the recorded version's description names at the commit the team was written for; a kit of another source is checked statically first, and the loader of the version checks the configuration before anything is written; and the configuration as the creator's pinned loader reads it beside that version.

import { kitOf } from '../../../build/render/kit/value.mjs';
import { SpecError } from '../../../build/spec/fields.mjs';
import { withoutTiers } from '../../../build/spec/kit/role-tiers.mjs';
import { lockedVersion } from '../../../edit/kit/version.mjs';
import { committedRecord } from '../../../edit/record.mjs';
import { missingOf, placesOf } from '../../kit-check/profile/carried/places.mjs';
import { isOwnersKit } from '../../kit-check/profile/shipped.mjs';
import { asInstalled } from '../../kit-check/settings/held.mjs';
import { readVersion } from '../../kit-check/version/read.mjs';
import { notHeldStop } from '../../kit-check/version/stops.mjs';
import { checkTag, checkedCommit, movedKit, newestTag } from '../../kit-tag.mjs';
import { SetupError } from '../../state.mjs';

function asSetup(read) {
  try {
    return read();
  } catch (error) {
    if (error instanceof SpecError) throw new SetupError(error.message);
    throw error;
  }
}

/** The version of the kit the team on main was written for, as its record names it, or null for a record from before versions were kept. */
export const recordedVersion = (root) => asSetup(() => committedRecord(root)?.kit ?? null);

const movedStop = ({ source, tag }, checked, now) => new SetupError(`${movedKit(source, tag, checked, now)}, and nothing was written`);

/** The commit the static check of a kit of another source passed at its tag, by the description it carries or the fixed contract, which must be `recorded` when that is given; the owner's kit is not checked and keeps `recorded`. */
function checkedAt({ source, tag }, recorded) {
  if (isOwnersKit(source)) return recorded;
  const { commit } = asSetup(() => readVersion({ source, tag }));
  if (recorded !== undefined && commit !== recorded) throw movedStop({ source, tag }, recorded, commit);
  return commit;
}

/** What `files`, a kit the setup fetched as `{kit, seeds}`, does not hold of the description of the version `recorded`, which stops when its tag left the commit the team was written for. */
function notHeld(recorded, files) {
  const { profile, settings, commit } = asSetup(() => readVersion(recorded, recorded.commit));
  if (recorded.commit !== undefined && commit !== recorded.commit) throw movedStop(recorded, recorded.commit, commit);
  return missingOf(placesOf(profile, settings), files);
}

/** Whether `a` and `b` name one source, any spelling of the owner's kit being the same. */
const sameSource = (a, b) => a === b || (isOwnersKit(a) && isOwnersKit(b));

/** The answer of `checkTag` without the files it fetched, which the steps after it do not take. */
const installable = ({ fetchedFiles, ...answer }) => answer;

/** The version of `kit`, `{source, ref}` as the spec or --from and --ref name it, that the setup installs in the project at `root` after the checks above: the recorded one unless `kit` names another source or tag, `{source, tag, commit, ships, snapshot, remove}`, checked with `config` by its own loader. */
export function versionToInstall(root, kit, config) {
  const recorded = recordedVersion(root);
  if (recorded === null) {
    const tag = kit.ref ?? newestTag(kit.source);
    return { source: kit.source, tag, ...installable(checkTag(kit.source, tag, config, checkedCommit(kit.source, tag))) };
  }
  const { source } = kit;
  const tag = kit.ref ?? (sameSource(source, recorded.source) ? recorded.tag : newestTag(source));
  if (sameSource(source, recorded.source) && tag === recorded.tag) return { source, tag, ...installable(checkTag(source, tag, config, checkedAt(recorded, recorded.commit))) };
  const fetched = checkTag(source, tag, config, checkedAt({ source, tag }));
  try {
    const missing = notHeld(recorded, fetched.fetchedFiles);
    if (missing.length > 0) throw new SetupError(notHeldStop({ source, tag }, missing));
  } catch (error) {
    fetched.remove();
    throw error;
  }
  return { source, tag, ...installable(fetched) };
}

/** The profile the kit `named` in the spec is read by: its own, else the description of the version the lock on HEAD names or, with none, of `target`, the kit the setup installs; null when neither names a version. */
function describedBy(root, named, target) {
  if (named.profile !== undefined) return named.profile;
  const { source, tag } = lockedVersion(root, target.source) ?? target;
  return tag === null ? null : asSetup(() => readVersion({ source, tag })).profile;
}

/** `config` as the creator's pinned loader reads it, without the tiers of the roles when the kit of the project at `root` is known to read them, by its description and, once installed, by its files on HEAD too; the same object for any other kit and for one that holds none. */
export function withoutReadTiers(config, root, named, target) {
  const without = withoutTiers(config);
  if (without === config) return config;
  const profile = describedBy(root, named, target);
  return profile !== null && kitOf(asInstalled(profile, root)).readsTier ? without : config;
}
