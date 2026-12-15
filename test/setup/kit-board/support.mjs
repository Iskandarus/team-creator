// The kits of the board cases: the loop kit and the fork whose own configuration keeps the board number, or that keep a board their own way, and the reads of the board the stand-in gh holds.

import { git } from '../../support.mjs';
import { configKit } from '../../build/config-file/support.mjs';
import { forkSpec, specOn } from '../../build/described-kit/support.mjs';
import { KEYS } from '../kit-profile/support.mjs';
import { BRANCH } from '../named-kit/support.mjs';

export const KIT_FILE = 'loop/config.toml';
export const WORDS = { todo: 'Todo', doing: 'Doing', done: 'Done' };
export const SET_WORDS = 'Set the Status options of the board to Todo, Doing, Done, in place of Todo, In Progress, Done.';
export const OWN_BOARD = "The kit has a board of its own: the setup makes none, and the owner sets it up by the kit's own instructions.";
export const OWN_ROADMAP = "The kit has a roadmap of its own: the setup adds no roadmap row, and the owner fills it by the kit's own instructions.";
export const KIT_TITLE = 'Install the kit of the team';
export const BOARD_TITLE = 'Install the kit of the team and point it at the board';
export const UNSET = 'CSVTIDY_AUTOPILOT_URL and CSVTIDY_AUTOPILOT_TOKEN are not set: set them for your account on this machine as the guide says, then run the check again.';
export const CHECK_HEADING = 'The check, with CSVTIDY_AUTOPILOT_TOKEN:';
export const STAYS_EMPTY = '`GITHUB_PROJECT` stays empty: the kit of this team keeps its board in its own way, so the service is given none.';
export const REGISTERING = '### Registering the project in the autopilot service';

const value = (key, answer = key) => ({ key, answer });

/** The configuration of the loop kit, kept in `KIT_FILE` with `values`, held by loop.sh. */
export const loopConfig = (values = [value('project.name'), value('board.number')]) => ({ files: ['loop.sh'], file: { path: KIT_FILE, format: 'toml', values } });

/** The starting texts of the board kit, each holding the board number 1, by format. */
export const STARTING_TEXTS = {
  toml: { path: KIT_FILE, from: 'templates/config.toml', text: 'name = "my project"\n\n[board]\nnumber = 1\n' },
  json: { path: 'loop/config.json', from: 'templates/config.json', text: '{"name": "my project", "board": {"number": 1}}\n' },
};

/** A loop kit whose starting text in `format` holds the board number 1, and the board spec on it with the board number `number` when given. */
export function startingTextTeam(format = 'toml', number) {
  const { path, from, text } = STARTING_TEXTS[format];
  const kit = configKit({ [from]: text });
  const spec = boardSpec(kit, { config: { files: ['loop.sh'], file: { path, format, from, values: [value('name', 'project.name'), value('board.number')] } } });
  return { kit, path, spec: number === undefined ? spec : { ...spec, project: { ...spec.project, board: { ...spec.project.board, number } } } };
}

/** The board of the loop kit, held by loop.sh, with the words Todo, Doing and Done. */
export const LOOP_BOARD = { files: ['loop.sh'], words: WORDS };

/** The loop spec on `kit` with its board and, unless `config` is undefined, the configuration that keeps the board number; `capabilities` over them. */
export const boardSpec = (kit, capabilities = { config: loopConfig() }) => specOn(kit, { capabilities: { board: LOOP_BOARD, ...capabilities } });

const SKILL_FILE = '.claude/skills/autopilot/SKILL.md';
const LACKING = Object.fromEntries(KEYS.filter((key) => key !== 'start' && key !== 'tasks').map((key) => [key, 'lacks']));

/** The go-cli spec on the fork `kit` at v3: start and the board held by its skill, the default ask step, and `config` when given. */
export function forkBoardSpec(kit, config) {
  const capabilities = {
    ...LACKING,
    start: { commands: [{ run: '/autopilot', held: SKILL_FILE }] },
    ownerQuestions: { commands: [{ run: 'node scripts/autopilot/skill.mjs ask', held: 'scripts/autopilot/skill.mjs: step ask' }] },
    board: { files: [SKILL_FILE], words: WORDS },
    ...(config === undefined ? {} : { config }),
  };
  return forkSpec(kit, capabilities);
}

/** The configuration of the fork, held by its kit.mjs, that keeps the board number in `KIT_FILE`. */
export const FORK_CONFIG = { files: ['scripts/autopilot/kit/kit.mjs'], file: { path: KIT_FILE, format: 'toml', values: [value('board.number')] } };

/** The fields of board `number` in the stand-in's `model`, each by its name with its options in order. */
export const fieldsOf = (model, number) => model.projects[number].fields.map(({ name, options }) => [name, options.map((option) => option.name)]);

/** The subjects of the commits of the setup branch of `repo` over main, the oldest first. */
export const subjectsOn = (repo) => git(['log', '--reverse', '--format=%s', `main..${BRANCH}`], repo).split('\n').filter(Boolean);

/** The calls of `calls` that start with one of `starts`. */
export const callsStarting = (calls, ...starts) => calls.filter((call) => starts.some((start) => call.startsWith(start)));

/** The lines of the section `REGISTERING` of `body`, up to the next heading of its level or above. */
export function registeringLines(body) {
  const lines = body.split('\n');
  const from = lines.indexOf(REGISTERING);
  if (from === -1) return [];
  const to = lines.findIndex((line, index) => index > from && /^#{1,3} /.test(line));
  return lines.slice(from + 1, to === -1 ? undefined : to);
}
