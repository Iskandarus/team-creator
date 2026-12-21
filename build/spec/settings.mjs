// The settings of the kit's configuration the owner chooses, by the kit's own names: how the spec gives each one, the value the kit takes without it and what the pull request says of it.

import { isDeepStrictEqual } from 'node:util';
import { DEFAULT_AT_ONCE } from '../../.kit/kit/scripts/autopilot/config/rules.mjs';
import { isPinnedKit } from '../../setup/kit-check/profile/shipped.mjs';
import { lackedByProfile } from '../../setup/kit-check/settings/held.mjs';
import { list, object } from './fields.mjs';
import { HEAVY_RUNS, RUN_ON, hasMarks, partsLeft } from './heavy-runs.mjs';
import { otherLines, otherNotInForce } from './kit/other-settings.mjs';

const CONFIG = 'autopilot.config.json';

const inFile = (name) => `(\`${name}\` of \`${CONFIG}\`)`;

const AT_ONCE_STEP = 'node scripts/autopilot/skill.mjs tasks-at-once';

const AT_ONCE = {
  name: 'tasks.atOnce',
  standard: DEFAULT_AT_ONCE,
  read: ({ tasks }) => (tasks === undefined ? undefined : object(tasks, 'tasks', ['atOnce'], ['atOnce']).atOnce),
  line: (number, standard) => `- Tasks at once: at most ${number}${number === standard ? `, the kit's own number, so \`${CONFIG}\` names none` : ` ${inFile('tasks.atOnce')}`}. A number set later with \`tasks-at-once\` wins until its \`reset\`.`,
};

const OPEN = `open ${inFile('liftedBans')}. A session nobody watches can then reach the whole GitHub API, and only the rules of the team and the settings of \`.claude/settings.json\` stand in the way. It counts once this is merged and fetched, and taking the field out closes it again.`;

const closedBy = (standard) => (standard === undefined ? `closed ${inFile('liftedBans')}.` : 'closed, as the kit ships it.');

const LIFTED_BANS = {
  name: 'liftedBans',
  standard: [],
  read: ({ liftedBans }) => (liftedBans === undefined ? undefined : [...new Set(list(liftedBans, 'liftedBans', (item) => item, { empty: true }))]),
  line: (bans, standard) => `- \`gh api\` in the sessions of the autopilot: ${bans.length === 0 ? closedBy(standard) : OPEN}`,
};

/** Those with a `line` of their own, the pull request's line on a value in force beside the kit's own one. */
const WITH_LINE = [AT_ONCE, LIFTED_BANS];

/** Each with its dotted `name`, the same in the spec and in the configuration, the `standard` value the pinned kit takes without it, `read`, its value in a raw spec or undefined, and optionally `holds`, whether a configuration has it in force, where the value alone does not tell. */
const SETTINGS = [...WITH_LINE, ...HEAVY_RUNS];

/** The values the pinned copy takes without each setting. */
const PINNED_VALUES = Object.fromEntries(SETTINGS.map(({ name, standard }) => [name, standard]));

/** The value the kit takes without the setting: the one of `ownValues`, the values of the version a team is written for, when they are known; else, for `kit` as a spec names it, the pinned copy's, and undefined for any other kit, whose own value the creator does not know. */
const standardOn = (kit, { name, standard }, ownValues) => {
  if (ownValues !== undefined) return ownValues[name];
  return isPinnedKit(kit ?? null) ? standard : undefined;
};

/** The values the kit of a team, `read` as readKitOf gives it, takes without a field, by the field: those its own description gives, the pinned copy's, or none known. */
export function ownValuesOf({ by, settings = [] }, kit) {
  if (by === 'kit') return Object.fromEntries(settings.map(({ field, default: value }) => [field, value]));
  return by === 'pinned' || (by === undefined && isPinnedKit(kit ?? null)) ? PINNED_VALUES : {};
}

/** `spec`, as the spec reader gives it, with `ownValues`, the values its kit, `read` as readKitOf gives it, takes without a field. */
export const withOwnValues = (spec, read) => ({ ...spec, ownValues: ownValuesOf(read, spec.kit) });

const settingNamed = (name) => SETTINGS.find((setting) => setting.name === name);

export const SETTING_FIELDS = WITH_LINE.map(({ name }) => name.split('.')[0]);

/** Whether the answer of the raw `spec` on the setting `name` is the value its kit, as `build` read it, is known to take without it. */
export const isKitsOwn = (spec, name, build) => isDeepStrictEqual(chosenSettings(spec)[name], standardOn(spec.kit, settingNamed(name), build?.kitOwnValues));

/** The settings the raw `spec` holds, as a value by name; their values are checked by the kit's loader. */
export const chosenSettings = (spec) => Object.fromEntries(SETTINGS.map(({ name, read }) => [name, read(spec)]).filter(([, value]) => value !== undefined));

/** The names of the settings a kit needs for `spec`, as the spec reader gives it: those it chose, and where the checks run for a check marked to stay here. */
export const usedSettings = ({ settings, checks }) => [...Object.keys(settings), ...(hasMarks(checks) && !(RUN_ON in settings) ? [RUN_ON] : [])];

/** The settings of `chosen` a configuration for `kit`, whose values without a field are `ownValues` when known, has to name: those whose value is not known to be the one the kit takes without them. */
export const notStandard = (chosen, kit, ownValues) => Object.fromEntries(SETTINGS.filter((setting) => setting.name in chosen && !isDeepStrictEqual(chosen[setting.name], standardOn(kit, setting, ownValues))).map(({ name }) => [name, chosen[name]]));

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

const mayHave = (kit, name) => kit?.profile === undefined || lackedByProfile([name], kit.profile).length === 0;

const once = (value) => (Array.isArray(value) ? [...new Set(value)] : value);

const valueHolds = (config, { name, standard }, value) => isDeepStrictEqual(once(valueIn(config, name)) ?? standard, value);

/** The names of the settings of `chosen` that are not known to be in force on `kit` under the project's own configuration `text`, all of them when it is no configuration; `spec` is the one they were read from. */
export function notInForce(chosen, text, kit, spec) {
  const config = parsed(text);
  const holds = (setting) => (setting.holds ?? valueHolds)(config, { name: setting.name, standard: standardOn(kit, setting, spec?.ownValues) }, chosen[setting.name], spec);
  return SETTINGS.filter((setting) => setting.name in chosen && (config === null || !holds(setting))).map(({ name }) => name);
}

/** What the build answers on the settings when the configuration of the project, `text`, stays as it is: those of `spec` not in force, the parts of the choice of where the heavy checks run that file does not hold, and whether it opens the command the owner gave no yes in force to. */
export function besideKept(spec, text) {
  const { settings, kit } = spec;
  const left = [...notInForce(settings, text, kit, spec), ...otherNotInForce(spec, parsed(text))];
  const bans = parsed(text)?.liftedBans;
  const opens = mayHave(kit, LIFTED_BANS.name) && Array.isArray(bans) && bans.includes('gh api');
  const answeredYes = settings.liftedBans?.length > 0 && !left.includes('liftedBans');
  const heavyRuns = left.includes(RUN_ON) ? { heavyRunsNotApplied: partsLeft(parsed(text), standardOn(kit, settingNamed(RUN_ON), spec.ownValues), spec) } : {};
  return { ...(left.length === 0 ? {} : { settingsNotApplied: left }), ...heavyRuns, ...(opens && !answeredYes ? { commandLeftOpen: true } : {}) };
}

/** What the document of the team on `kit`, whose values without a field are `ownValues` when known, says of the number of tasks at once, or null when the spec names none. */
export function tasksAtOnce({ 'tasks.atOnce': number }, kit, ownValues) {
  if (number === undefined) return null;
  return { authors: `${number} author${number === 1 ? '' : 's'}`, tasks: `${number} task${number === 1 ? '' : 's'}`, standard: standardOn(kit, AT_ONCE, ownValues), step: AT_ONCE_STEP };
}

const STILL_OPEN = `- \`gh api\`, the one command that can do anything on GitHub, is still open to the sessions of the autopilot: the project's own \`${CONFIG}\`, which the creator leaves as it is, opens it. To close it, take the field \`liftedBans\` out of that file; it closes once that change is merged and fetched.`;

/** The pull request's line that `given`, a list of settings with their values as text, is not applied after a `build` that kept or did not find the configuration of the project. */
export function notAppliedLine(given, build) {
  const why = (build.removed ?? []).includes(CONFIG) ? `The project removed ${CONFIG}` : `The project's own ${CONFIG} is kept`;
  return `- ${why}, so these are not applied: ${given.join(', ')}.`;
}

/** The pull request's lines on the settings of the raw `spec`, after a `build` that kept or did not find the configuration of the project and read the values its kit takes without a field. */
export function settingLines(spec, build) {
  const chosen = chosenSettings(spec);
  const given = WITH_LINE.filter(({ name }) => name in chosen);
  const left = given.map(({ name }) => name).filter((name) => build?.settingsNotApplied?.includes(name));
  const others = otherLines(spec, build);
  const inForce = [...given.filter(({ name }) => !left.includes(name)).map((setting) => setting.line(chosen[setting.name], standardOn(spec.kit, setting, build?.kitOwnValues))), ...others.inForce];
  const open = build?.commandLeftOpen ? [STILL_OPEN] : [];
  const notApplied = [...left.map((name) => `${name}: ${JSON.stringify(chosen[name])}`), ...others.left];
  if (notApplied.length === 0) return [...open, ...inForce];
  return [notAppliedLine(notApplied, build), ...open, ...inForce];
}
