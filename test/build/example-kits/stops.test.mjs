import { buildAway, exampleProfile, exampleSpec, kitLineOf } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { hasCreatorFolder, statusOf } from '../../setup/kit-check/named-kit.mjs';
import { buildOn, goProject, proposeOn } from '../described-kit/support.mjs';
import { branchesOf, git, removeTempFolders } from '../../support.mjs';
import { CCPM_START, exampleKit } from './fixtures.mjs';

after(removeTempFolders);

const BOT = 'team spec: owner.channel is bot, and the kit of the team cannot ask the owner outside the chat: say chat.';

for (const name of ['spec-kit', 'ccpm']) {
  test(`TC-example-kit-profiles-04 a team on ${name} with the questions in the bot stops before its kit is fetched`, () => {
    const kit = exampleKit(name);
    const { repo } = goProject();
    const main = git(['rev-parse', 'main'], repo);

    const run = buildAway(repo, exampleSpec(exampleProfile(name, kit), 'bot'), [kit.url]);

    assert.deepEqual([run.status, run.stdout, run.stderr], [1, '', `${BOT}\n`]);
    assert.deepEqual([branchesOf(repo), git(['rev-parse', 'main'], repo), statusOf(repo), hasCreatorFolder(repo)], [['main'], main, '', false]);
    assert.deepEqual(run.left, []);
  });
}

test('TC-example-kit-profiles-05 ccpm pinned by a commit its main has since moved past is built, and named without a tag', () => {
  const kit = exampleKit('ccpm');
  const { repo } = goProject();

  const built = buildOn(repo, exampleSpec(exampleProfile('ccpm', kit)));
  const proposed = proposeOn(repo);

  assert.equal(built.status, 0, built.stderr);
  assert.equal(proposed.status, 0, proposed.stderr);
  const line = kitLineOf(proposed.pulls[0].body);
  assert.ok(line.startsWith(`- The team runs on the kit \`${kit.url}\` at \`${kit.commit}\`.`), line);
  assert.equal(line.includes(', the commit'), false);
});

test('TC-example-kit-profiles-05 ccpm pinned at the tip of its main, which has dropped its start file, stops the build', () => {
  const kit = exampleKit('ccpm');
  const { repo } = goProject();
  const main = git(['rev-parse', 'main'], repo);

  const run = buildOn(repo, exampleSpec(exampleProfile('ccpm', kit, kit.tip)));

  const stop = `the kit at ${kit.tip} of ${kit.url} is not as its profile describes it, and nothing was written; it does not hold:\n- start: ${CCPM_START}\n`;
  assert.deepEqual([run.status, run.stdout, run.stderr], [1, '', stop]);
  assert.deepEqual([branchesOf(repo), git(['rev-parse', 'main'], repo), statusOf(repo)], [['main'], main, '']);
});
