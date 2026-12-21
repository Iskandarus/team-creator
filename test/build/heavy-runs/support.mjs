// The specs of a team whose heavy checks run in the cloud, the section of its pull request on it, and a stand-in for the cloud's own command that logs its calls.

import { CLONE, ghCalls, pinnedKitSource, projectWithOrigin, specOf, tempFolder } from '../../support.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { sectionText } from '../../edit/support.mjs';
import { namedKitEnvironment } from '../../setup/kit-check/named-kit.mjs';

export const PLACE = 'Where the heavy checks run';
export const KIT_IMAGE = 'autopilot/autopilot-kit:2';
export const OWN_IMAGE = 'autopilot/csvtidy:1';
export const REMOTE = { account: 'main', image: KIT_IMAGE };

export const ACCOUNT_NUMBER = '123456789012';
const HEX = '0123456789abcdef0';

/** A whole entry of an accounts file with made-up names, each put together here so that no file holds one of their form. */
export const ENTRY = {
  profile: 'a-profile-name',
  region: 'eu-central-1',
  cluster: 'a-cluster-name',
  bucket: 'a-bucket-name',
  subnets: [['subnet', HEX].join('-')],
  securityGroup: ['sg', HEX].join('-'),
  executionRole: ['arn', 'aws', 'iam', '', ACCOUNT_NUMBER, 'role/a-role-name'].join(':'),
  cpu: 1024,
  memory: 2048,
};
export const REGISTRY_IMAGE = `${ACCOUNT_NUMBER}.dkr.ecr.${ENTRY.region}.amazonaws.com/autopilot/csvtidy:1`;
export const CLOUD_LINE = `- The cloud is reached by the entry \`main\` of \`cloud-accounts.json\` on the computer that runs the checks, with the image \`${KIT_IMAGE}\`. The creator started nothing in the cloud; each check that runs there costs money.`;
export const HERE_LINE = '- The owner chose this computer: every heavy check runs on it and nothing goes to a cloud.';

/** The section of a hybrid team on the pinned kit whose cloud is not set up yet. */
export const NOT_SET_UP = [
  '- The cloud is not set up yet, so `checks.runOn` is `local`: every heavy check runs on this computer and nothing is paid for.',
  `- To set it up, the owner takes the steps under "What the owner sets up" of \`.claude/skills/autopilot/references/remote-checks.md\`, which comes with the kit, pushes the image \`${OWN_IMAGE}\` there and gives \`cloud-accounts.json\` of this computer the entry \`main\`.`,
  '- To switch, change `checks.runOn` in `autopilot.config.json` from `local` to `hybrid` in a pull request, or ask the creator to edit the team.',
];

/** The go-cli spec with `checks` over its checks, its check gofmt marked to stay here when `marked`, and `fields` over the rest. */
export function heavySpec({ checks = {}, marked = true, ...fields } = {}) {
  const spec = specOf('go-cli');
  if (marked) spec.checks.areas[0].checks[0].local = true;
  return { ...spec, checks: { ...spec.checks, ...checks }, ...fields };
}

/** The spec of an owner whose cloud is set up, unless `fields` say otherwise, with `checks` over its checks. */
export const cloudSpec = ({ checks = {}, ...fields } = {}) => heavySpec({ checks: { runOn: 'hybrid', ...checks }, remote: REMOTE, cloudReady: true, ...fields });

/** The cloud spec of an owner who has not set the cloud up. */
export const waitingSpec = ({ image = OWN_IMAGE, ...fields } = {}) => cloudSpec({ remote: { account: 'main', image }, cloudReady: false, ...fields });

/** The cloud spec with the limit `localLimitMinutes` of a run on this computer. */
export const limitedSpec = (localLimitMinutes, fields = {}) => cloudSpec({ ...fields, checks: { localLimitMinutes } });

/** The lines of the pull request `body` on where the heavy checks run, without their heading. */
export const placeIn = (body) => sectionText(body, PLACE).split('\n').filter(Boolean).slice(1);

/** Runs `use` with a stand-in `aws` first on the PATH and answers what it was called with; one call of the test's own comes first and shows that it is found. */
export function callsOfAws(use) {
  const folder = tempFolder('fake-aws-');
  const log = join(folder, 'aws.log');
  if (process.platform === 'win32') writeFileSync(join(folder, 'aws.cmd'), `@echo %*>>"${log}"\r\n`);
  else {
    writeFileSync(join(folder, 'aws'), `#!/bin/sh\necho "$@" >> "${log}"\n`);
    chmodSync(join(folder, 'aws'), 0o755);
  }
  const path = process.env.PATH;
  process.env.PATH = `${folder}${delimiter}${path}`;
  try {
    spawnSync('aws probe', { shell: true });
    use();
  } finally {
    process.env.PATH = path;
  }
  return ghCalls(log).map((line) => line.trim());
}

/** What `list.mjs` answers for `args` on a new project, its machine's folder `machine` and the owner's kit sent to `standIn`, by default the stand-in of the pinned tag, with the whole text it printed. */
export function listedWith(args = [], { machine = tempFolder('no-accounts-'), standIn = pinnedKitSource().url } = {}) {
  const { env } = namedKitEnvironment({ ...process.env, AUTOPILOT_RESOURCES_DIR: machine }, { standIn });
  const { repo } = projectWithOrigin();
  const list = join(CLONE, 'setup', 'kit-check', 'settings', 'list.mjs');
  const run = spawnSync(process.execPath, [list, '--target', repo, ...args], { cwd: CLONE, env, encoding: 'utf8', windowsHide: true });
  assert.equal(run.stderr, '');
  return { status: run.status, text: run.stdout, answer: JSON.parse(run.stdout) };
}

