import { removeTempFolders } from '../../support.mjs';
import { after, test } from 'node:test';
import { forkKit } from '../../setup/kit-check/named-kit.mjs';
import { assertStopped, without } from '../kit-settings/support.mjs';
import { REMOTE, cloudSpec, heavySpec } from './support.mjs';

after(removeTempFolders);

const COMPLETE = {
  profile: 'checks', region: 'eu-central-1', cluster: 'checks', bucket: 'checks-of-the-owner', subnets: ['subnet-0123456789abcdef0'], securityGroup: 'sg-0123456789abcdef0',
  executionRole: 'arn:aws:iam::123456789012:role/checks', image: '123456789012.dkr.ecr.eu-central-1.amazonaws.com/autopilot/csvtidy:1', cpu: 1024, memory: 2048,
};
const BY_KIT = 'team spec: the configuration it gives is refused by the kit: autopilot.config.json: ';
const account = (name) => cloudSpec({ remote: { ...REMOTE, account: name } });
const image = (name) => cloudSpec({ remote: { ...REMOTE, image: name } });

const REFUSED = [
  ['the complete section of the kit', cloudSpec({ remote: COMPLETE }), 'team spec: remote.profile is not a field.'],
  ['a cloud with no choice', heavySpec({ remote: REMOTE, cloudReady: true }), 'team spec: remote is only for checks.runOn cloud or hybrid.'],
  ['a cloud beside this computer', cloudSpec({ checks: { runOn: 'local' } }), 'team spec: remote is only for checks.runOn cloud or hybrid.'],
  ['a cloud said to be ready with no choice', heavySpec({ cloudReady: true }), 'team spec: cloudReady is only for checks.runOn cloud or hybrid.'],
  ['a cloud said to be ready beside this computer', heavySpec({ checks: { runOn: 'local' }, cloudReady: false }), 'team spec: cloudReady is only for checks.runOn cloud or hybrid.'],
  ['a cloud with no word on whether it is set up', cloudSpec({ cloudReady: undefined }), 'team spec: cloudReady is missing.'],
  ['a word that is no yes or no', cloudSpec({ cloudReady: 'yes' }), 'team spec: cloudReady must be true or false.'],
  ['both with no cloud named', heavySpec({ checks: { runOn: 'hybrid' } }), `${BY_KIT}checks.runOn must be "local" without a remote section.`],
  ['a place the kit does not know', cloudSpec({ checks: { runOn: 'aws' } }), `${BY_KIT}checks.runOn must be "local", "cloud" or "hybrid".`],
  ['an account number', account('123456789012'), `${BY_KIT}remote.account is missing or not of its form.`],
  ['an image with a registry', image(COMPLETE.image), `${BY_KIT}remote.image must be a repository and a tag with no registry when remote.account is set.`],
  ...[true, false].map((cloudReady) => [`a check that stays here beside the cloud alone, cloudReady ${cloudReady}`, cloudSpec({ checks: { runOn: 'cloud' }, cloudReady }), `${BY_KIT}checks.areas[0].checks[0].local is not used with checks.runOn "cloud".`]),
];

for (const [name, spec, line] of REFUSED) {
  test(`TC-heavy-runs-04 an answer that does not fit stops the build with one line: ${name}`, () => {
    assertStopped(spec, line);
  });
}

test('a check marked to stay here is stopped on a kit without the choice as the choice itself is', () => {
  const { url } = forkKit(without(['checks.runOn']));

  assertStopped(heavySpec({ kit: { source: url, ref: 'v3' } }), `the kit at v3 of ${url} has no setting checks.runOn, and nothing was written: leave it out of the team spec, or name a kit that has it`);
});
