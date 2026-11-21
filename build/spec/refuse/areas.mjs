// Refuses a check area that covers a folder of another role, so an area checks its own role's code and only the docs its tests open.

import { refuse } from '../fields.mjs';

const ownerOf = (anchor, roles) => roles
  .flatMap(({ name, folders }) => folders.filter((folder) => anchor.startsWith(folder)).map((folder) => ({ name, length: folder.length })))
  .sort((a, b) => b.length - a.length)[0]?.name;

/** Refuses the first path of `checks.areas` that is a whole folder of a role other than the one whose code the area checks. */
export function refuseForeignAreaPaths(checks, roles) {
  for (const [index, area] of (Array.isArray(checks?.areas) ? checks.areas : []).entries()) {
    const paths = Array.isArray(area?.paths) ? area.paths : [];
    const owner = ownerOf(area.folder === '.' || area.folder === undefined ? String(paths[0] ?? '') : `${area.folder}/`, roles);
    if (owner === undefined) continue;
    for (const path of paths) {
      const other = roles.find(({ name, folders }) => name !== owner && folders.includes(path));
      if (other) refuse(`checks.areas[${index}].paths`, `holds a whole folder of roles.${other.name}: an area covers its own role's folders, and outside them only a folder whose doc a test of the area opens`);
    }
  }
}
