// The steps of the setup the kit of a team has a use for: its install, the default board, the roadmap rows and where its first tasks go, read from the profile of the kit.

import { kitOf } from '../../build/render/kit/value.mjs';
import { LACKS } from '../kit-check/profile/capabilities.mjs';
import { shippedProfile } from '../kit-check/profile/shipped.mjs';

export const NO_BOARD = 'The kit has no board: the setup makes none.';
export const OWN_BOARD = "The kit has a board of its own: the setup makes none, and the owner sets it up by the kit's own instructions.";
export const NO_ROADMAP = 'The kit has no roadmap: the setup adds no roadmap row.';
export const OWN_ROADMAP = "The kit has a roadmap of its own: the setup adds no roadmap row, and the owner fills it by the kit's own instructions.";

/** Where the first tasks of a kit that keeps them elsewhere than in GitHub issues go: the files of its task list, else its commands. */
function taskPlace({ commands, files }) {
  if (files.length > 0) return [...new Set(files.map(({ path }) => path))].join(', ');
  return `the place its own commands read them from, ${[...new Set(commands.map(({ run }) => `\`${run}\``))].join(', ')}`;
}

/** The first plain file of a task list kept in files and the line its profile names for a task there, or null when it names none. */
function entryOf({ files, entry }) {
  if (entry === undefined) return null;
  return { path: files.find(({ kind }) => kind === 'file').path, entry };
}

/** What the setup does for the kit of `spec`, as `validSpec` read it: `way` of its install, whether the team has `autopilot.config.json` (`config`), `board` and `roadmap` each `default`, `own` or `none`, `tasks` in `issues` or else the place the owner adds them, `entry` the file and the line of a task the setup appends the first tasks to, or null, and whether the kit has the default `update` and `ask`. */
export function stepsOf(spec) {
  const profile = spec.kit?.profile ?? shippedProfile();
  const kit = kitOf(profile);
  const board = kit.lacks.board ? 'none' : kit.own.status && kit.own.config ? 'default' : 'own';
  const roadmap = kit.lacks.roadmap ? 'none' : kit.own.queue && board === 'default' ? 'default' : 'own';
  return {
    way: profile.install.way,
    config: kit.own.config,
    board,
    roadmap,
    tasks: kit.inIssues ? 'issues' : taskPlace(profile.capabilities.tasks),
    entry: kit.inIssues ? null : entryOf(profile.capabilities.tasks),
    updates: profile.capabilities.update !== LACKS && profile.capabilities.update.commands.some(({ held }) => held.item === 'scripts/autopilot/kit/kit.mjs: command update'),
    asks: kit.own.ask,
  };
}

/** The lines that tell the owner the first `tasks` of a kit that keeps them at `place`, in the owner's order. */
export const taskListLines = (place, tasks) => [`The kit keeps its tasks in ${place}: the owner adds these first tasks there, in this order:`, ...tasks.map(({ title }, index) => `${index + 1}. ${title}`)];
