// Where the heavy checks of a team run: the owner's choice, the limit of a run on this computer, the checks marked to stay on it, and the cloud with the word on whether it is set up.

import { isDeepStrictEqual } from 'node:util';
import { LOCAL_LIMIT_MINUTES } from '../../.kit/kit/scripts/autopilot/config/load.mjs';
import { ownersPages } from '../../setup/kit-check/settings/clouds.mjs';
import { object, refuse } from './fields.mjs';

export const RUN_ON = 'checks.runOn';
export const LOCAL_LIMIT = 'checks.localLimitMinutes';
export const HEAVY_RUN_FIELDS = ['remote', 'cloudReady'];

const HERE = 'local';
const ONLY_AWAY = `is only for ${RUN_ON} cloud or hybrid`;

const listOf = (value) => (Array.isArray(value) ? value : []);
const checksOf = (checks) => [...listOf(checks?.always), ...listOf(checks?.areas).flatMap((area) => listOf(area?.checks))];

/** Whether a check of `checks` says if it stays on this computer, which only a kit with the choice reads. */
export const hasMarks = (checks) => checksOf(checks).some((check) => check?.local !== undefined);

const ALWAYS = 'always';

/** The checks of `checks` by the name the kit gives them, each with the label and the folder of its area, or as one of every change. */
function placedChecks(checks) {
  const placed = (list, place) => listOf(list).map((check) => ({ ...place, name: check?.name ?? listOf(check?.run).join(' '), isLocal: check?.local === true }));
  return [...placed(checks?.always, { isAlways: true }), ...listOf(checks?.areas).flatMap((area) => placed(area?.checks, { isAlways: false, label: area?.label, folder: area?.folder }))];
}

/** Whether two checks stand at one place: areas are told apart by their labels when both have one, else by their folders. */
function isOnePlace(one, other) {
  if (one.isAlways || other.isAlways) return one.isAlways === other.isAlways;
  return one.label && other.label ? one.label === other.label : one.folder === other.folder;
}

const placeOf = ({ isAlways, label, folder }) => (isAlways ? ALWAYS : label || folder);

/** What each of `rows` is called: its name, and its place too where a check of `all` has that name at another place. */
const calledAmong = (all, rows) => [...new Set(rows.map((row) => (all.some((other) => other.name === row.name && !isOnePlace(other, row)) ? `${row.name} (${placeOf(row)})` : row.name)))];

const marked = (rows) => rows.filter(({ isLocal }) => isLocal);
const missingIn = (rows, others) => rows.filter((row) => !others.some((other) => other.name === row.name && isOnePlace(other, row)));

/** The checks of `checks` marked to stay on this computer, as the pull request calls them. */
export function keptHere(checks) {
  const all = placedChecks(checks);
  return calledAmong(all, marked(all));
}

function withoutMarks(checks) {
  const unmarked = (list) => list.map(({ local, ...check }) => check);
  return { ...checks, always: unmarked(checks.always), areas: checks.areas.map((area) => ({ ...area, checks: unmarked(area.checks) })) };
}

const isAway = (checks) => ![undefined, HERE].includes(checks?.runOn);

/** The cloud of the raw spec as `{remote, ready}`, or null when it names none; the kit's loader checks the values of `remote`, and refuses a choice that needs it and has none. */
export function cloudOf({ checks, remote, cloudReady }) {
  if (!isAway(checks)) {
    for (const [field, value] of Object.entries({ remote, cloudReady, [LOCAL_LIMIT]: checks?.localLimitMinutes })) if (value !== undefined) refuse(field, ONLY_AWAY);
    return null;
  }
  if (remote === undefined) return null;
  object(remote, 'remote', ['account', 'image', 'cpu', 'memory'], ['account', 'image']);
  if (cloudReady === undefined) refuse('cloudReady', 'is missing');
  if (typeof cloudReady !== 'boolean') refuse('cloudReady', 'must be true or false');
  return { remote, ready: cloudReady };
}

/** The word a configuration gets for the owner's `choice`: this computer until the cloud is set up. */
export const runOnWritten = (choice, ready) => (ready === false ? HERE : choice);

/** Whether the word on where the checks run is another than `word` in `config`, as it stands or once it has the section of `cloud`: a pinned kit, whose `standard` is known, reads a section with no word as hybrid. */
function isOtherWord(config, standard, word, cloud) {
  const unnamed = (remote) => (standard === undefined || remote === undefined ? standard : 'hybrid');
  return [config?.remote, cloud?.remote].some((remote) => (config?.checks?.runOn ?? unnamed(remote)) !== word);
}

/** The parts of the choice of `spec` that the project's own `config` does not hold, or null when it holds them all: the word, the section of the cloud, the checks it does not mark and those it alone marks. */
export function partsLeft(config, standard, { settings, checks, cloud }) {
  const runOn = config === null || isOtherWord(config, standard, runOnWritten(settings[RUN_ON], cloud?.ready), cloud);
  if (cloud === null) return runOn ? { runOn, remote: false, unmarked: [], onlyThere: [] } : null;
  const [chosen, held] = [placedChecks(checks), placedChecks(config?.checks)];
  const called = (rows) => calledAmong([...chosen, ...held], rows);
  const parts = {
    runOn,
    remote: !isDeepStrictEqual(config?.remote, cloud.remote),
    unmarked: called(missingIn(marked(chosen), marked(held))),
    onlyThere: called(missingIn(marked(held), marked(chosen))),
  };
  return parts.runOn || parts.remote || parts.unmarked.length > 0 || parts.onlyThere.length > 0 ? parts : null;
}

/** The settings of this choice, as build/spec/settings.mjs describes them. */
export const HEAVY_RUNS = [
  { name: RUN_ON, standard: HERE, read: ({ checks }) => checks?.runOn, holds: (config, { standard }, choice, spec) => partsLeft(config, standard, spec) === null },
  { name: LOCAL_LIMIT, standard: LOCAL_LIMIT_MINUTES, read: ({ checks }) => checks?.localLimitMinutes },
];

/** What the build answers on a cloud of `spec` that is not set up yet: the pages of its kit, read through `files`, with the owner's steps. */
export const stepsOf = ({ cloud }, files) => (cloud?.ready === false ? { cloudSteps: ownersPages(files) } : {});

/** `config` with the cloud of `spec`, when it names one. */
export const withCloud = (config, { cloud }) => (cloud === null ? config : { ...config, remote: cloud.remote });

/** `config`, which holds the owner's choice as `spec` gives it, as it is written: no mark for this computer alone, and this computer until the cloud is set up. */
export function asWritten(config, { settings, cloud }) {
  if (settings[RUN_ON] === HERE) return { ...config, checks: withoutMarks(config.checks) };
  return cloud?.ready === false ? { ...config, checks: { ...config.checks, runOn: runOnWritten(settings[RUN_ON], false) } } : config;
}
