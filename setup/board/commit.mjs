// The commit that points the kit at its board: the board number in autopilot.config.json, or in the kit's own configuration file, with the new hash of that file in the creator's record.

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONFIG_FILE } from '../../.kit/kit/scripts/autopilot/config/load.mjs';
import { git, trackedFiles, tryGit } from '../../build/git.mjs';
import { hashOf } from '../../build/ownership.mjs';
import { withBoard } from '../../build/render/config.mjs';
import { setValues } from '../../build/render/kit/config/values.mjs';
import { TEAM_RECORD, recordText } from '../../edit/record.mjs';
import { boardCommit, kitBoardCommit } from '../install/texts.mjs';
import { SetupError } from '../state.mjs';

/** Puts the hash of `text`, the new text of `path`, into the creator's record when the record lists that path; answers the new text of the record, or null when it does not. */
function recordHash(root, path, text) {
  if (!trackedFiles(root).includes(TEAM_RECORD)) return null;
  let record;
  try {
    record = JSON.parse(readFileSync(join(root, TEAM_RECORD), 'utf8'));
  } catch {
    throw new SetupError(`${TEAM_RECORD} is not valid JSON; the owner fixes it on main, and runs the setup again.`);
  }
  if (typeof record?.files?.[path] !== 'string') return null;
  const listed = recordText({ ...record, files: { ...record.files, [path]: hashOf(Buffer.from(text, 'utf8')) } });
  writeFileSync(join(root, TEAM_RECORD), listed);
  return listed;
}

/** The file that keeps the number of `board`, its text with that number and the message of its commit: the kit's own configuration of `kitBoard`, else `autopilot.config.json` from `raw`. */
function pointed(root, raw, board, kitBoard) {
  if (kitBoard == null) return { path: CONFIG_FILE, text: `${JSON.stringify(withBoard(raw, board.number), null, 2)}\n`, message: boardCommit(board) };
  const { path, format, key } = kitBoard;
  const text = setValues(readFileSync(join(root, path), 'utf8'), format, [{ key, value: board.number }], path);
  return { path, text, message: kitBoardCommit(board, path) };
}

/** Commits the number of `target.board` into the file that keeps it, with its new hash in the creator's record, unless that file holds the number already; `commit` commits what is staged with a message. Answers the bytes of each file it wrote by its path. */
export function commitBoard(root, raw, { board, kitBoard }, commit) {
  const { path, text, message } = pointed(root, raw, board, kitBoard);
  const recorded = recordHash(root, path, text);
  writeFileSync(join(root, path), text);
  git(['--literal-pathspecs', 'add', '--', path, ...(recorded === null ? [] : [TEAM_RECORD])], root);
  if (!tryGit(['diff', '--cached', '--quiet'], root).ok) commit(message);
  return new Map([[path, text], [TEAM_RECORD, recorded]].filter(([, written]) => written !== null).map(([file, written]) => [file, Buffer.from(written, 'utf8')]));
}
