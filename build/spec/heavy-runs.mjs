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

/** The names of the checks of `checks` marked to stay on this computer, as the kit names them. */
export const keptHere = (checks) => [...new Set(checksOf(checks).filter((check) => check?.local === true).map(({ name, run }) => name ?? listOf(run).join(' ')))];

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

/** Whether `config` runs the heavy checks as `spec` has them, in the same cloud and with the same checks on this computer. */
function holds(config, { standard }, choice, { checks, cloud }) {
  const unnamed = standard === undefined || config.remote === undefined ? standard : 'hybrid';
  if ((config.checks?.runOn ?? unnamed) !== runOnWritten(choice, cloud?.ready)) return false;
  if (choice === HERE) return true;
  return isDeepStrictEqual(config.remote, cloud.remote) && isDeepStrictEqual(keptHere(config.checks).sort(), keptHere(checks).sort());
}

/** The settings of this choice, as build/spec/settings.mjs describes them. */
export const HEAVY_RUNS = [
  { name: RUN_ON, standard: HERE, read: ({ checks }) => checks?.runOn, holds },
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
