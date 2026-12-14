// What a kit that is not the default one has under names of its own, as the templates write it: its commands and files, and the words it has for a task, its end and its states.

import { LACKS } from '../../../setup/kit-check/profile/capabilities.mjs';
import { shippedProfile } from '../../../setup/kit-check/profile/shipped.mjs';
import { codes, spoken } from '../context.mjs';

const TASK = 'task';
const ISSUE = /^issue$/i;
const PLAIN_WORDS = /^(?=.{1,30}$)[A-Za-z]+(?:[ -][A-Za-z]+)?$/;

const entriesOf = ({ commands, files }) => [...commands.map(({ run, held }) => ({ text: run, item: held.item })), ...files.map(({ path, item }) => ({ text: path, item }))];

const held = Object.values(shippedProfile().capabilities).filter((capability) => capability !== LACKS);
const DEFAULT_ITEMS = new Set(held.flatMap(entriesOf).map(({ item }) => item));

const SUBJECTS = {
  start: 'starting a run',
  tasks: 'the tasks',
  config: 'the settings',
  worktrees: 'the worktrees',
  formCheck: 'the form check',
  commitHooks: 'the commit hooks',
  board: 'the states of the work',
  roadmap: 'the roadmap',
  ownerQuestions: 'the questions to the owner',
  testers: 'the testers',
  review: 'the review',
  journal: 'the record of a run',
  longRuns: 'the long runs',
};

const phraseOf = (entries) => spoken(codes([...new Set(entries.map(({ text }) => text))]));

/** The commands and the files of `capability` as one phrase, for the sentences that stand in place of the default kit's; empty when the kit lacks it. */
export const othersOf = (capability) => (capability === LACKS ? '' : phraseOf(entriesOf(capability)));

/** What a kit has beside the default kit's items under each capability of `keys`, whose sentences stay the default kit's: the subject and the names. */
export const moreOf = (capabilities, keys) => keys
  .map((key) => ({ subject: SUBJECTS[key], names: phraseOf(entriesOf(capabilities[key]).filter(({ item }) => !DEFAULT_ITEMS.has(item))) }))
  .filter(({ names }) => names !== '');

/** What the kit calls a task, a word or two of Latin letters alone since the agents' files say it, and whether that is an issue of GitHub; how a finished one is marked, and whether the mark is a line of a file. */
export function taskWords({ words, commands }, others) {
  const task = PLAIN_WORDS.test(words.task ?? '') ? words.task : TASK;
  return {
    task,
    inIssues: ISSUE.test(task),
    marks: others !== '' || words.done !== undefined,
    done: words.done === undefined ? 'done' : `\`${words.done}\``,
    inFile: others !== '' && commands.length === 0,
  };
}

const wordsOf = (capability) => (capability === LACKS ? [] : Object.values(capability.words));

/** The states of the kit's board in the order of its profile, empty when the profile gives none. */
export const statesOf = (board) => (wordsOf(board).length === 0 ? '' : `\`${wordsOf(board).join(', ')}\``);

/** Whether the states of `board` are those of the default kit, which its sentences name. */
export const hasDefaultStates = (board) => statesOf(board) === statesOf(shippedProfile().capabilities.board);
