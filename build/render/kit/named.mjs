// What a kit that is not the default one has under names of its own, as the templates write it: its commands and files, and the words it has for a task, its end and its states.

import { LACKS, isIssue } from '../../../setup/kit-check/profile/capabilities.mjs';
import { shippedProfile } from '../../../setup/kit-check/profile/shipped.mjs';
import { spoken } from '../context.mjs';

const TASK = 'task';
const PLAIN_WORDS = /^(?=.{1,30}$)[A-Za-z]+(?:[ -][A-Za-z]+)?$/;

export const IN_REPOSITORY = " in the kit's repository";

const entriesOf = ({ commands, files }) => [...commands.map(({ run, held }) => ({ text: run, item: held.item })), ...files.map(({ path, item }) => ({ text: path, item, isFile: true }))];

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
  cloudChecks: 'the checks in the cloud',
  longRuns: 'the long runs',
};

/** The `text` of an entry in backticks, a file as one of the kit's repository unless it stands `inProject`. */
export const nameOf = ({ text, isFile }, inProject) => `\`${text}\`${isFile && !inProject ? IN_REPOSITORY : ''}`;

const phraseOf = (entries, inProject) => spoken([...new Set(entries.map((entry) => nameOf(entry, inProject)))]);

/** The commands and the files of `capability` as one phrase, for the sentences that stand in place of the default kit's; empty when the kit lacks it. A file of a kit that does not stand in the project is named as a file of the kit's repository. */
export const othersOf = (capability, inProject = true) => (capability === LACKS ? '' : phraseOf(entriesOf(capability), inProject));

/** What a kit has beside the default kit's items under each capability of `keys`, whose sentences stay the default kit's: the subject, the names and whether it `asks` the owner. */
export const moreOf = (capabilities, keys, inProject = true) => keys
  .map((key) => ({ subject: SUBJECTS[key], asks: key === 'ownerQuestions', names: phraseOf(entriesOf(capabilities[key]).filter(({ item }) => !DEFAULT_ITEMS.has(item)), inProject) }))
  .filter(({ names }) => names !== '');

/** The files another kit names under `capability`, whatever commands stand beside them; none when `others` is empty. */
const filesOf = (capability, others) => (others === '' ? [] : [...new Set(capability.files.map(({ path }) => path))]);

/** What the kit calls a task, a word or two of Latin letters alone since the agents' files say it, and how a finished one is marked: `inFile` by a line of a file, `markedAfter` after the merge when the list is no file. */
export function taskWords(tasks, others) {
  const { words } = tasks;
  const task = PLAIN_WORDS.test(words.task ?? '') ? words.task : TASK;
  const mark = words.done === undefined ? 'done' : `\`${words.done}\``;
  const inFile = filesOf(tasks, others).length > 0;
  const listed = others === '' ? '' : ' in the task list';
  const marked = others === '' && words.done === undefined ? '' : `marked ${mark}${listed}`;
  return {
    task,
    inIssues: isIssue(task),
    mark,
    marked,
    markedAfter: inFile ? '' : marked,
    inFile,
  };
}

/** What the Lead writes itself, and what its last commit on the branch of a task does to a task list and a roadmap kept in files; each one phrase, empty when there is nothing. */
export function leadsPart({ task, mark, inIssues, inFile }, { tasks, roadmap }, others, inProject = true) {
  const listed = filesOf(tasks, others.tasks);
  const ordered = filesOf(roadmap, others.roadmap).filter((path) => !listed.includes(path));
  const rows = ordered.length > 0;
  return {
    leadWrites: spoken([...(inIssues ? [] : ['the test cases']), ...(inFile ? ['the marks of the task list'] : []), ...(rows ? ['the rows of the roadmap'] : [])]),
    lastCommit: spoken([...(inFile ? [`marks the ${task} ${mark} in the task list`] : []), ...(rows ? [`takes the row of the ${task} out of ${spoken(ordered.map((path) => nameOf({ text: path, isFile: true }, inProject)))}`] : [])]),
  };
}

const wordsOf = (capability) => (capability === LACKS ? [] : Object.values(capability.words));

/** The states of the kit's board in the order of its profile, empty when the profile gives none. */
export const statesOf = (board) => (wordsOf(board).length === 0 ? '' : `\`${wordsOf(board).join(', ')}\``);

/** Whether the states of `board` are those of the default kit, which its sentences name. */
export const hasDefaultStates = (board) => statesOf(board) === statesOf(shippedProfile().capabilities.board);
