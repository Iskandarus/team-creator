// The versions a kit's source lists, each a tag of the form v<n> or v<n>.<n> with the commit it gives, read by one ls-remote and nothing fetched.

import { git, lines } from '../../../.kit/kit/scripts/autopilot/kit/git.mjs';

const VERSION_TAG = /^refs\/tags\/(v\d+(?:\.\d+)*)(\^\{\})?$/;

const numbersOf = (tag) => tag.slice(1).split('.').map(Number);

/** The order of two version tags, the newer first. */
export function newerFirst(a, b) {
  const [first, second] = [numbersOf(a), numbersOf(b)];
  for (let index = 0; index < Math.max(first.length, second.length); index += 1) {
    if ((first[index] ?? 0) !== (second[index] ?? 0)) return (second[index] ?? 0) - (first[index] ?? 0);
  }
  return 0;
}

/** The version tags of `source` as a map of tag to the commit it gives, or `{reason}` when the source cannot be listed. */
export function listedVersions(source) {
  const listed = git(['ls-remote', '--tags', '--', source]);
  if (!listed.ok) return { reason: `the source ${source} does not exist or cannot be read` };
  const tags = new Map();
  for (const line of lines(listed.stdout)) {
    const [object, ref] = line.split('\t');
    const [, tag, peeled] = VERSION_TAG.exec(ref ?? '') ?? [];
    if (tag !== undefined && (peeled !== undefined || !tags.has(tag))) tags.set(tag, object);
  }
  return { tags };
}

/** The newest version of `source` as `{tag, commit}`, or `{reason}` when it cannot be listed or lists none. */
export function newestVersion(source) {
  const { tags, reason } = listedVersions(source);
  if (reason !== undefined) return { reason };
  if (tags.size === 0) return { reason: `the kit source ${source} has no tag of the form v<n>` };
  const [tag] = [...tags.keys()].sort(newerFirst);
  return { tag, commit: tags.get(tag) };
}
