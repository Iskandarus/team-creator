// The items of `install.files` a kit installed by `copy` writes, at their paths in the project, refused before anything is fetched where the team keeps its own files or where a part is not plain.

import { projectPath } from './into.mjs';
import { folded, onTeamPlace, placeOf, plainParts, underSharedFile } from './places.mjs';

const REFUSED = ['team', 'local', 'built'];

/** Whether the item `kind` of a copy at `path` in the project lands where the team keeps its files, or at or under `config`, the folded path of the kit's own configuration file. */
function onPlace(kind, path, config) {
  const low = folded(path);
  const onConfig = config !== undefined && (low === config || low.startsWith(`${config}/`));
  if (kind === 'folder') return onConfig || onTeamPlace(path);
  return onConfig || REFUSED.includes(placeOf(path)) || underSharedFile(path);
}

/** Refuses the first item of the `install.files` of a copy, read as `install`, that lands in a place of the team, of the build or of the personal files, under a shared file, or on the configuration file `capabilities.config.file` names, and then the first whose path in the project has a part that is not plain; `refuse(field, problem)` is the profile reader's own. */
export function refuseTeamPlaces(install, capabilities, refuse) {
  if (install.way !== 'copy') return;
  const file = capabilities.config?.file?.path;
  const config = file === undefined ? undefined : folded(file);
  const index = install.files.findIndex(({ kind, path }) => onPlace(kind, projectPath(install.into, path), config));
  if (index !== -1) refuse(`install.files[${index}]`, 'lies where the team keeps its own files');
  const odd = install.files.findIndex(({ path }) => !plainParts(projectPath(install.into, path)));
  if (odd !== -1) refuse(`install.files[${odd}]`, 'is not a plain file of a project');
}
