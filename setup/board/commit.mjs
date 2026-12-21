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

/** The text of the creator's record with the hash of `text`, the new text of `path`, or null when the record does not list that path. */
function recordWithHash(root, path, text) {
  if (!trackedFiles(root).includes(TEAM_RECORD)) return null;
  let record;
  try {
    record = JSON.parse(readFileSync(join(root, TEAM_RECORD), 'utf8'));
  } catch {
    throw new SetupError(`${TEAM_RECORD} is not valid JSON; the owner fixes it on main, and runs the setup again.`);
  }
  if (typeof record?.files?.[path] !== 'string') return null;
  return recordText({ ...record, files: { ...record.files, [path]: hashOf(Buffer.from(text, 'utf8')) } });
}

/** The file that keeps the number of `board`, its text with that number and the message of its commit: the kit's own configuration of `kitBoard`, else `autopilot.config.json` from `raw`. */
function pointed(root, raw, board, kitBoard) {
  if (kitBoard == null) return { path: CONFIG_FILE, text: `${JSON.stringify(withBoard(raw, board.number), null, 2)}\n`, message: boardCommit(board) };
  const { path, format, key } = kitBoard;
  const text = setValues(readFileSync(join(root, path), 'utf8'), format, [{ key, value: board.number }], path);
  return { path, text, message: kitBoardCommit(board, path) };
}

/** Commits the number of `target.board` into the file that keeps it, with its new hash in the creator's record, unless that file holds the number already; `wrote` gets the bytes of each file it writes by its path before the first write, and `commit` commits what is staged with a message. */
export function commitBoard(root, raw, { board, kitBoard }, wrote, commit) {
  const { path, text, message } = pointed(root, raw, board, kitBoard);
  const recorded = recordWithHash(root, path, text);
  const files = [[path, text], ...(recorded === null ? [] : [[TEAM_RECORD, recorded]])].map(([file, written]) => [file, Buffer.from(written, 'utf8')]);
  wrote(new Map(files));
  for (const [file, bytes] of files) writeFileSync(join(root, file), bytes);
  git(['--literal-pathspecs', 'add', '--', ...files.map(([file]) => file)], root);
  if (!tryGit(['diff', '--cached', '--quiet'], root).ok) commit(message);
}
