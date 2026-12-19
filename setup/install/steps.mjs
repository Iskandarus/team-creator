// The steps of the setup the kit of a team has a use for: its install, the default board, the roadmap rows and where its first tasks go, read from the profile of the kit.

import { configFileOf } from '../../build/render/kit/config/file.mjs';
import { standsInProject } from '../../build/render/kit/form-check.mjs';
import { nameOf } from '../../build/render/kit/named.mjs';
import { kitOf } from '../../build/render/kit/value.mjs';
import { LACKS } from '../kit-check/profile/capabilities.mjs';
import { atProjectPaths } from '../kit-check/profile/project/into.mjs';
import { shippedProfile } from '../kit-check/profile/shipped.mjs';

export const NO_BOARD = 'The kit has no board: the setup makes none.';
export const OWN_BOARD = "The kit has a board of its own: the setup makes none, and the owner sets it up by the kit's own instructions.";
export const NO_ROADMAP = 'The kit has no roadmap: the setup adds no roadmap row.';
export const OWN_ROADMAP = "The kit has a roadmap of its own: the setup adds no roadmap row, and the owner fills it by the kit's own instructions.";

/** Where the first tasks of a kit that keeps them elsewhere than in GitHub issues go: the files of its task list, else its commands. */
function taskPlace({ commands, files }, install) {
  const inProject = standsInProject(install);
  if (files.length > 0) return [...new Set(files.map(({ path }) => (inProject ? path : nameOf({ text: path, isFile: true }, inProject))))].join(', ');
  return `the place its own commands read them from, ${[...new Set(commands.map(({ run }) => `\`${run}\``))].join(', ')}`;
}

/** The first plain file of a task list kept in files and the line its profile names for a task there, or null when it names none. */
function entryOf({ files, entry }) {
  if (entry === undefined) return null;
  return { path: files.find(({ kind }) => kind === 'file').path, entry };
}

/** The key the kit's own configuration file of `profile` keeps the board number at, or undefined. */
const boardKeyOf = (profile) => configFileOf(profile)?.values.find(({ answer }) => answer === 'board.number')?.key;

/** What the setup does with the board of the kit of `profile`: `default` for the default kit's, `mapped` for a board whose number the kit's own configuration file keeps, `own` for one the owner sets up by the kit's instructions, `none` for a kit without a board. */
export function boardKind(profile, kit = kitOf(profile)) {
  if (kit.lacks.board) return 'none';
  if (kit.own.status && kit.own.config) return 'default';
  return boardKeyOf(profile) === undefined ? 'own' : 'mapped';
}

export const setsUpBoard = (board) => board === 'default' || board === 'mapped';

/** The board of a `mapped` kit: the path, the format and the key of the file that keeps its number, the kit's starting text of that file (`from`, undefined for none), and the words of its states in their order. */
function mappedBoard(profile) {
  const { path, format, from } = configFileOf(profile);
  return { path, format, key: boardKeyOf(profile), from, words: Object.values(profile.capabilities.board.words) };
}

/** What the setup does for the kit of `spec`, as `validSpec` read it: `way` of its install, whether the team has `autopilot.config.json` (`config`), `board` as `boardKind` answers it and `kitBoard` the board of a `mapped` one (else null), `roadmap` `default`, `own` or `none`, `tasks` in `issues` or else the place the owner adds them, `entry` the file and the line of a task the setup appends the first tasks to, or null, each file at its path in the project, and whether the kit has the default `update` and `ask`. */
export function stepsOf(spec) {
  const profile = atProjectPaths(spec.kit?.profile ?? shippedProfile());
  const kit = kitOf(profile);
  const board = boardKind(profile, kit);
  const roadmap = kit.lacks.roadmap ? 'none' : kit.own.queue && board === 'default' ? 'default' : 'own';
  return {
    way: profile.install.way,
    config: kit.own.config,
    board,
    kitBoard: board === 'mapped' ? mappedBoard(profile) : null,
    roadmap,
    tasks: kit.inIssues ? 'issues' : taskPlace(profile.capabilities.tasks, profile.install),
    entry: kit.inIssues ? null : entryOf(profile.capabilities.tasks),
    updates: profile.capabilities.update !== LACKS && profile.capabilities.update.commands.some(({ held }) => held.item === 'scripts/autopilot/kit/kit.mjs: command update'),
    asks: kit.own.ask,
  };
}

/** The lines that tell the owner the first `tasks` of a kit that keeps them at `place`, in the owner's order. */
export const taskListLines = (place, tasks) => [`The kit keeps its tasks in ${place}: the owner adds these first tasks there, in this order:`, ...tasks.map(({ title }, index) => `${index + 1}. ${title}`)];
