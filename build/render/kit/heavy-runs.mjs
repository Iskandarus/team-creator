// What the pull request says of where the heavy checks of a team run.

import { OWNERS_STEPS } from '../../../setup/kit-check/settings/clouds.mjs';
import { LOCAL_LIMIT, RUN_ON, keptHere, runOnWritten } from '../../spec/heavy-runs.mjs';
import { isKitsOwn, notAppliedLine } from '../../spec/settings.mjs';
import { codes, spoken } from '../context.mjs';
import { standsInProject } from './form-check.mjs';
import { IN_REPOSITORY } from './named.mjs';

const HERE_LINE = '- The owner chose this computer: every heavy check runs on it and nothing goes to a cloud.';
const ONLY_CLOUD_LINE = '- The owner chose `cloud`: every heavy check runs in the cloud, and when it gives no answer the check stops and nothing runs on this computer.';
const WAITING_LINE = `- The cloud is not set up yet, so \`${RUN_ON}\` is \`local\`: every heavy check runs on this computer and nothing is paid for.`;

function hybridLine(checks) {
  const here = codes(keptHere(checks)).join(', ');
  const split = here === '' ? 'no check is marked `"local": true`, so every heavy check runs in the cloud' : `the checks marked \`"local": true\` run on this computer (${here}), every other heavy check runs in the cloud`;
  return `- The owner chose \`hybrid\`: ${split}, and this computer takes over when the cloud gives no answer.`;
}

const cloudLine = ({ account, image }) => `- The cloud is reached by the entry \`${account}\` of \`cloud-accounts.json\` on the computer that runs the checks, with the image \`${image}\`. The creator started nothing in the cloud; each check that runs there costs money.`;

/** The line on what is left to do for a cloud of the kit whose owner's steps stand on the pages `steps`. */
function setUpLine({ account, image }, { cloudSteps: steps }, { install }) {
  const come = steps.length === 1 ? 'which comes' : 'which come';
  const pages = `${spoken(codes(steps), 'or')}${standsInProject(install) ? `, ${come} with the kit` : IN_REPOSITORY}`;
  return `- To set it up, the owner takes the steps under "${OWNERS_STEPS}" of ${pages}, pushes the image \`${image}\` there and gives \`cloud-accounts.json\` of this computer the entry \`${account}\`.`;
}

const switchLine = (choice) => `- To switch, change \`${RUN_ON}\` in \`autopilot.config.json\` from \`local\` to \`${choice}\` in a pull request, or ask the creator to edit the team.`;

function limitLine(spec) {
  const { checks: { localLimitMinutes: limit }, cloudReady } = spec;
  const later = cloudReady === false ? ' It counts once the cloud is switched on.' : '';
  if (limit === false) return `- A run on this computer has no limit of its own and never moves to the cloud (\`${LOCAL_LIMIT}\` is \`false\`).${later}`;
  const minutes = `${limit} minute${limit === 1 ? '' : 's'}`;
  const [own, field] = isKitsOwn(spec, LOCAL_LIMIT) ? [", the kit's own limit", ''] : ['', ` (\`${LOCAL_LIMIT}\`)`];
  return `- A run on this computer may take ${minutes}${own}; past that it is stopped and done once in the cloud${field}.${later}`;
}

function inForceLines({ checks, remote, cloudReady }, build, profile) {
  if (remote === undefined) return [HERE_LINE];
  if (!cloudReady) return [WAITING_LINE, setUpLine(remote, build, profile), switchLine(checks.runOn)];
  return [checks.runOn === 'cloud' ? ONLY_CLOUD_LINE : hybridLine(checks), cloudLine(remote)];
}

const markOn = (names) => `"local": true on ${codes(names).join(', ')}`;

/** The parts `left` of the choice that the project's own configuration does not hold, each with the value the creator would write there. */
function choiceGiven({ checks, remote, cloudReady }, left) {
  return [
    ...(left.runOn ? [`${RUN_ON}: ${JSON.stringify(runOnWritten(checks.runOn, cloudReady))}`] : []),
    ...(left.remote ? [`remote: ${JSON.stringify(remote)}`] : []),
    ...(left.unmarked.length === 0 ? [] : [markOn(left.unmarked)]),
    ...(left.onlyThere.length === 0 ? [] : [`no ${markOn(left.onlyThere)} (that file has it)`]),
  ];
}

/** The lines on where the heavy checks of the raw `spec` run after `build`, on the kit of `profile`; none when the owner was not asked. */
export function heavyRunLines(spec, build, profile) {
  if (spec.checks?.runOn === undefined) return [];
  const isLeft = (name) => build?.settingsNotApplied?.includes(name) === true;
  const limit = spec.checks.localLimitMinutes;
  const left = [...(isLeft(RUN_ON) ? choiceGiven(spec, build.heavyRunsNotApplied) : []), ...(isLeft(LOCAL_LIMIT) ? [`${LOCAL_LIMIT}: ${JSON.stringify(limit)}`] : [])];
  const choice = isLeft(RUN_ON) ? [] : inForceLines(spec, build, profile);
  const setUp = isLeft(RUN_ON) && spec.cloudReady === false ? [setUpLine(spec.remote, build, profile)] : [];
  const limited = limit === undefined || isLeft(RUN_ON) || isLeft(LOCAL_LIMIT) ? [] : [limitLine(spec)];
  return [...choice, ...(left.length === 0 ? [] : [notAppliedLine(left, build)]), ...setUp, ...limited];
}
