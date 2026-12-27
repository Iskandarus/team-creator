// The version of the kit an edit writes the team by: the one its record names, another one only when the new spec names its tag, and for a record from before versions were kept the one the project's lock names for the owner's kit, else the newest.

import { isDeepStrictEqual } from 'node:util';
import { LOCK_FILE } from '../../.kit/kit/scripts/autopilot/kit/project.mjs';
import { headBytes } from '../../build/git.mjs';
import { SpecError } from '../../build/spec/fields.mjs';
import { commitHash, tagName } from '../../build/spec/kit/address.mjs';
import { isOwnersKit, namedVersion } from '../../setup/kit-check/named.mjs';
import { shippedProfile } from '../../setup/kit-check/profile/shipped.mjs';
import { readVersion } from '../../setup/kit-check/version/read.mjs';

const refused = () => {
  throw new SpecError('refused');
};

function parsed(bytes) {
  try {
    const lock = JSON.parse(String(bytes));
    return lock !== null && typeof lock === 'object' && !Array.isArray(lock) ? lock : null;
  } catch {
    return null;
  }
}

/** The version of the kit at `source`, the owner's by default, that the lock on HEAD of the project at `root` names, or null when it names another kit or none that fits. */
export function lockedVersion(root, source = shippedProfile().source) {
  const bytes = headBytes(root, LOCK_FILE);
  const lock = bytes === null ? null : parsed(bytes);
  if (lock === null || !sameSource(lock.source, source)) return null;
  try {
    const version = { source, tag: tagName(lock.tag, 'tag', refused) };
    return typeof lock.commit === 'string' && /^[0-9a-f]{40}$/.test(lock.commit) ? { ...version, commit: commitHash(lock.commit, 'commit', refused) } : version;
  } catch (error) {
    if (error instanceof SpecError) return null;
    throw error;
  }
}

const sameSource = (a, b) => a === b || (isOwnersKit(a) && isOwnersKit(b));

/** The version an edit of the team of `record` reads for `kit`, the new spec's as the spec reader gives it; undefined for a kit that spec describes by a profile. */
export function editVersion(root, record, kit) {
  if (kit?.profile !== undefined) return undefined;
  const recorded = record.kit;
  if (kit?.ref !== undefined) return recorded !== null && sameSource(recorded.source, kit.source) && recorded.tag === kit.ref ? recorded : namedVersion(kit);
  return recorded ?? lockedVersion(root) ?? namedVersion(kit);
}

/** The version the team of `record` was written for as `{seed, profile}`, the one `read` gave when it is the same, else read again; undefined for a record that names none, and null when it cannot be read. */
export function earlierKit(record, read) {
  const recorded = record.kit;
  if (recorded === null) return undefined;
  if (read.version !== undefined && isDeepStrictEqual({ source: read.version.source, tag: read.version.tag }, { source: recorded.source, tag: recorded.tag })) return read;
  try {
    return readVersion({ source: recorded.source, tag: recorded.tag }, recorded.commit);
  } catch (error) {
    if (error instanceof SpecError) return null;
    throw error;
  }
}
