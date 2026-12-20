// The copies on disk an undo works with, so that at no step the only copy of the owner's bytes is in memory or in a file about to go: those from before to put back (`kept`) and those it finds (`found`), and what the stop says of the folders that stay.

import { gitCommonDir } from '../../build/git.mjs';
import { linkedParent } from '../install/command/instructions/held.mjs';
import { namedPaths } from '../state.mjs';
import { foundCopies } from './found.mjs';
import { keptCopies } from './kept.mjs';

const backLine = ({ folder, back }) => `The setup put back ${namedPaths(back)}, which changed while it ran, and keeps the bytes it found there in ${folder}: the owner takes out what they saved themselves and removes the folder, which stops no later run.`;

const awayLine = ({ folder, away }) => `The setup took away ${namedPaths(away)}, which appeared while the kit's installer ran and ${away.length === 1 ? 'is no file of the kit, and keeps it' : 'are no files of the kit, and keeps them'} in ${folder}: the owner takes out what is theirs and removes the folder, which stops no later run.`;

const asideLine = ({ folder, aside }) => `The setup moved ${aside.length === 1 ? 'the link' : 'the links'} ${namedPaths(aside)}, which stood where git writes the project, into ${folder}, and wrote nothing through ${aside.length === 1 ? 'it' : 'them'}: the owner puts back what is theirs and removes the folder, which stops no later run.`;

/** The copies of one setup of the project at `root`. */
export function copiesOf(root) {
  const common = gitCommonDir(root);
  const kept = keptCopies(root, common);
  const found = foundCopies(root, common);
  const remember = (path, before, mode) => {
    try {
      kept.keep(path, before, mode);
      return true;
    } catch {
      return false;
    }
  };
  return {
    kept,
    found,
    /** Makes the copy from before hold `before`, as contentAt answers it, with `mode` at `path`; answers whether it does. */
    remember,
    /** Puts on disk what an undo is about to handle at `path`: `before`, as contentAt answers what it puts back there, with `mode`, unless undefined, and what lies there now; answers whether both are. */
    secure: (path, before, mode) => (before === undefined || remember(path, before, mode)) && found.copy(path),
    /** Puts back the copy from before of `path`, once what lies there now is kept; answers whether it is back. */
    restore(path) {
      try {
        if (!kept.has(path) || linkedParent(root, path) || !found.copy(path)) return false;
        kept.putBack(path);
        return kept.holds(path);
      } catch {
        return false;
      }
    },
    /** Removes the copy from before, once nothing is left to undo. */
    discard: () => kept.discard(),
    /** Drops every copy the project needs no more; answers the lines on what the undo found and what stays of the copy from before, as `{folder, paths}` or null. */
    settle() {
      const left = found.settle();
      const lines = left === null ? [] : [[left.back, backLine], [left.away, awayLine], [left.aside, asideLine]].filter(([paths]) => paths.length > 0).map(([, line]) => line(left));
      return { lines, kept: kept.settle() };
    },
  };
}
