// What the pull request says of where the heavy checks of a team run.

import { OWNERS_STEPS } from '../../../setup/kit-check/settings/clouds.mjs';
import { RUN_ON, keptHere, runOnWritten } from '../../spec/heavy-runs.mjs';
import { notAppliedLine } from '../../spec/settings.mjs';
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

function inForceLines({ checks, remote, cloudReady }, build, profile) {
  if (remote === undefined) return [HERE_LINE];
  if (!cloudReady) return [WAITING_LINE, setUpLine(remote, build, profile), switchLine(checks.runOn)];
  return [checks.runOn === 'cloud' ? ONLY_CLOUD_LINE : hybridLine(checks), cloudLine(remote)];
}

/** What the project's own configuration lacks of the choice, each with the value the creator would write there. */
function choiceGiven({ checks, remote, cloudReady }) {
  const marked = remote === undefined ? [] : codes(keptHere(checks));
  return [
    `${RUN_ON}: ${JSON.stringify(runOnWritten(checks.runOn, cloudReady))}`,
    ...(remote === undefined ? [] : [`remote: ${JSON.stringify(remote)}`]),
    ...(marked.length === 0 ? [] : [`"local": true on ${marked.join(', ')}`]),
  ];
}

/** The lines on where the heavy checks of the raw `spec` run after `build`, on the kit of `profile`; none when the owner was not asked. */
export function heavyRunLines(spec, build, profile) {
  if (spec.checks?.runOn === undefined) return [];
  if (!build?.settingsNotApplied?.includes(RUN_ON)) return inForceLines(spec, build, profile);
  return [notAppliedLine(choiceGiven(spec), build), ...(spec.cloudReady === false ? [setUpLine(spec.remote, build, profile)] : [])];
}
