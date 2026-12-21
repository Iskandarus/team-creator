// What the setup and the install of a kit left at each path they wrote, known without the disk: the bytes or the hash of a file, the target of a link, or, for a kit's own installer, whose bytes nobody knows before it runs, what was read there after it (`{read}`), which may be the owner's.

import { join } from 'node:path';
import { sameContent as hasHash } from '../../.kit/kit/scripts/autopilot/kit/project.mjs';
import { contentAt, sameContent } from '../install/command/instructions/held.mjs';
import { stepsIn } from '../install/reach.mjs';
import { blobOf, kindAt } from './files.mjs';

const holds = (left, content) => (left?.hash === undefined ? sameContent(left?.read ?? left, content) : Buffer.isBuffer(content) && hasHash(content, left.hash));

/** Answers whether `content` at a path of `root` is what the setup or the kit left there, by `wrote`, what each path they wrote held then; two names of one place on disk count as one path. */
export function leftBy(root, wrote) {
  const stepsOf = stepsIn(root);
  const placeOf = (path) => stepsOf(path).at(-1).at;
  const left = new Map([...wrote].map(([path, content]) => [placeOf(path), content]));
  return (path, content) => holds(left.get(placeOf(path)), content);
}

/** Answers whether a file has the bytes of a file of the kit's `tree`, by path to `{object}`. */
export function shippedBy(tree) {
  const objects = new Set([...tree.values()].map(({ object }) => object));
  const [like] = objects;
  return (file) => like !== undefined && kindAt(file) === 'file' && objects.has(blobOf(file, like));
}

/** Answers whether what lies at a path of `root` now is surely the setup's or the kit's: what `wrote` knows was written there, or, at a path of `fresh`, a file `shipped` finds in the kit. */
export function kitsIn(root, { wrote = new Map(), fresh = [], shipped = () => false }) {
  const isKnown = leftBy(root, new Map([...wrote].filter(([, left]) => left?.read === undefined)));
  const created = new Set(fresh);
  return (path) => {
    try {
      return isKnown(path, contentAt(root, path)) || (created.has(path) && shipped(join(root, path)));
    } catch {
      return false;
    }
  };
}
