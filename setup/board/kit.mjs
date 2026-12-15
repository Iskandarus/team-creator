// The board of a kit that keeps its number in a configuration file of its own: the board that file names on main, or one created once; linked, with the kit's words as its Status options in their order.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { STATUS_FIELD } from '../../.kit/kit/scripts/autopilot/parallel/project.mjs';
import { trackedFiles } from '../../build/git.mjs';
import { ConfigTextError, setValues, valuesIn } from '../../build/render/kit/config/values.mjs';
import { SpecError } from '../../build/spec/fields.mjs';
import { waitOutRateLimits } from '../github/rate-limits.mjs';
import { kitSeeds } from '../kit-check/named.mjs';
import { SetupError, mustGh } from '../state.mjs';
import { plainFileIn } from '../task-list/append.mjs';
import { createBoard, hasStatusBoardView, linkToRepository, rewriteOptions, takeBoard, viewGuide } from './github.mjs';

const ITEM_LIMIT = '2000';

/** The starting text `from` of `kit`, the spec's, read at its pin; a kit that cannot be read stops with the build's line. */
function startingText(kit, from) {
  try {
    return kitSeeds(kit).seed(from);
  } catch (error) {
    if (error instanceof SpecError) throw new SetupError(error.message);
    throw error;
  }
}

/** The number the kit's starting text of `kitBoard` holds at its key, undefined for a kit with none. */
const startingNumber = (kit, { format, key, from }) => (from === undefined ? undefined : valuesIn(startingText(kit, from), format, [key])?.get(key)?.value);

/** Refuses a file the setup could not write the board number into, before anything is written. */
function mustTakeNumber(text, { path, format, key }, base) {
  try {
    setValues(text, format, [{ key, value: 1 }], path);
  } catch (error) {
    if (error instanceof ConfigTextError) throw new SetupError(`${error.message}, so the setup cannot point the kit at its board: the owner fixes it on ${base}, and runs the setup again; nothing was changed.`);
    throw error;
  }
}

/** The board `kitBoard`, as `stepsOf` answers it, with `named`: the whole number above 0 its file on `base` holds at its key, unless the spec gave no number and it is the number the kit's starting text holds; undefined for none. With `recorded`, a board the setup record holds, the kit is not read. */
export function kitBoardOnMain(root, spec, kitBoard, base, recorded) {
  const { path, format, key } = kitBoard;
  if (!trackedFiles(root).includes(path)) throw new SetupError(`${path} is not on ${base}: merge the team's pull request first.`);
  if (!plainFileIn(root, path)) throw new SetupError(`${path} is no plain file of the project, or is reached through a link, so the setup does not write the board number into it; nothing was changed.`);
  const text = readFileSync(join(root, path), 'utf8');
  mustTakeNumber(text, kitBoard, base);
  const value = valuesIn(text, format, [key])?.get(key)?.value;
  if (!Number.isInteger(value) || value < 1) return { ...kitBoard, named: undefined };
  const leftByBuild = !recorded && spec.project.board.number === undefined && startingNumber(spec.kit, kitBoard) === value;
  return { ...kitBoard, named: leftByBuild ? undefined : value };
}

const where = (number, owner) => [String(number), '--owner', owner, '--format', 'json'];

/** Makes the kit's `words` the Status options of the board while it has no cards; on a board with cards a missing word is left to the owner, since a rewrite of the options clears the status of every card. */
function setWords(root, at, number, words, say) {
  if (words.length === 0) return;
  const field = JSON.parse(mustGh(['project', 'field-list', ...where(number, at.owner)], root)).fields.find(({ name }) => name === STATUS_FIELD);
  if (!field) throw new SetupError(`The board has no ${STATUS_FIELD} field.`);
  const names = (field.options ?? []).map(({ name }) => name);
  if (names.join('\n') === words.join('\n')) return;
  const cards = JSON.parse(mustGh(['project', 'item-list', ...where(number, at.owner), '--limit', ITEM_LIMIT], root)).items ?? [];
  if (cards.length === 0) {
    rewriteOptions(root, field, words, say);
    return;
  }
  const missing = words.filter((word) => !names.includes(word));
  if (missing.length > 0) say(`The board has cards, so the setup leaves its ${STATUS_FIELD} options ${names.join(', ')} as they are: the owner adds ${missing.join(', ')} by hand, since a rewrite of the options would clear the status of every card.`);
}

function kitBoardSteps({ root, spec, kitBoard, record, say }) {
  const at = { owner: spec.project.board.owner, repository: spec.project.repository, file: kitBoard.path };
  if (!record.state.board) {
    if (kitBoard.named === undefined) createBoard(root, at, spec, record, say);
    else takeBoard(root, at, kitBoard.named, record, say);
  }
  const { board } = record.state;
  linkToRepository(root, at, record, say);
  setWords(root, at, board.number, kitBoard.words, say);
  const guide = hasStatusBoardView(root, board) ? [] : [viewGuide(board, at.owner)];
  for (const line of guide) say(line);
  return { board, guide };
}

/** Takes the board the kit's own configuration names on main or creates one unless the record holds a board, links it, makes the kit's words its Status options, and answers it with the owner's steps by hand; every gh call waits out rate limits, pausing with `sleep`. */
export function setUpKitBoard({ sleep, ...step }) {
  const restore = waitOutRateLimits({ say: step.say, sleep });
  try {
    return kitBoardSteps(step);
  } finally {
    restore();
  }
}
