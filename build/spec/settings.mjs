// The settings of the kit's configuration the owner chooses, by the kit's own names: how the spec gives each one, the value the kit takes without it and what the pull request says of it.

import { isDeepStrictEqual } from 'node:util';
import { DEFAULT_AT_ONCE } from '../../.kit/kit/scripts/autopilot/config/rules.mjs';
import { object } from './fields.mjs';

const CONFIG = 'autopilot.config.json';

const inFile = (name) => `(\`${name}\` of \`${CONFIG}\`)`;

const AT_ONCE = {
  name: 'tasks.atOnce',
  standard: DEFAULT_AT_ONCE,
  read: ({ tasks }) => (tasks === undefined ? undefined : object(tasks, 'tasks', ['atOnce'], ['atOnce']).atOnce),
  line: (number) => `- Tasks at once: at most ${number}${number === DEFAULT_AT_ONCE ? `, the kit's own number, so \`${CONFIG}\` names none` : ` ${inFile('tasks.atOnce')}`}. A number set later with \`tasks-at-once\` wins until its \`reset\`.`,
};

/** Each with its dotted `name`, the same in the spec and in the configuration, the `standard` value the kit takes without it, `read`, its value in a raw spec or undefined, and `line`, the pull request's line on a value in force. */
const SETTINGS = [AT_ONCE];

export const SETTING_FIELDS = SETTINGS.map(({ name }) => name.split('.')[0]);

/** The settings the raw `spec` holds, as a value by name; their values are checked by the kit's loader. */
export const chosenSettings = (spec) => Object.fromEntries(SETTINGS.map(({ name, read }) => [name, read(spec)]).filter(([, value]) => value !== undefined));

/** The settings of `chosen` a configuration has to name: those whose value is not the one the kit takes without them. */
export const notStandard = (chosen) => Object.fromEntries(SETTINGS.filter(({ name, standard }) => name in chosen && !isDeepStrictEqual(chosen[name], standard)).map(({ name }) => [name, chosen[name]]));

function withValue(config, [key, ...rest], value) {
  return { ...config, [key]: rest.length === 0 ? value : withValue(config[key] ?? {}, rest, value) };
}

/** The configuration `config` with every setting of `chosen` at its place. */
export const withSettings = (config, chosen) => Object.entries(chosen).reduce((held, [name, value]) => withValue(held, name.split('.'), value), config);

const valueIn = (config, name) => name.split('.').reduce((held, key) => held?.[key], config);

function parsed(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** The names of the settings of `chosen` that are not in force under the project's own configuration `text`, all of them when it is no configuration. */
export function notInForce(chosen, text) {
  const config = parsed(text);
  return SETTINGS.filter(({ name, standard }) => name in chosen && (config === null || !isDeepStrictEqual(valueIn(config, name) ?? standard, chosen[name]))).map(({ name }) => name);
}

/** What the document of the team says of the number of tasks at once, or null when the spec names none. */
export function tasksAtOnce({ 'tasks.atOnce': number }) {
  if (number === undefined) return null;
  return { authors: `${number} author${number === 1 ? '' : 's'}`, tasks: `${number} task${number === 1 ? '' : 's'}`, standard: DEFAULT_AT_ONCE };
}

/** The pull request's lines on the settings of the raw `spec`, after a `build` that kept or did not find the configuration of the project. */
export function settingLines(spec, build) {
  const chosen = chosenSettings(spec);
  const left = (build?.settingsNotApplied ?? []).filter((name) => name in chosen);
  const inForce = SETTINGS.filter(({ name }) => name in chosen && !left.includes(name)).map(({ name, line }) => line(chosen[name]));
  if (left.length === 0) return inForce;
  const why = (build.removed ?? []).includes(CONFIG) ? `The project removed ${CONFIG}` : `The project's own ${CONFIG} is kept`;
  return [`- ${why}, so these are not applied: ${left.map((name) => `${name}: ${JSON.stringify(chosen[name])}`).join(', ')}.`, ...inForce];
}
