import { removeTempFolders } from '../../support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { mergedTeam, specOn } from '../../build/described-kit/support.mjs';
import { loopKit } from '../kit-profile/support.mjs';
import { namedSetup } from '../named-kit/support.mjs';
import { ghCalls, runRegister, runSetup } from '../support.mjs';

after(removeTempFolders);

const OWN_ASK = { ownerQuestions: { commands: [{ run: './loop.sh ask', held: 'loop.sh' }] } };
const NOTHING_TO_REGISTER = 'The kit of this team asks the owner its own way: there is nothing to register in the autopilot service.\n';

/** The loop spec on `kit` with the bot channel, no service and a kit that asks the owner by its own command. */
function botSpec(kit) {
  const spec = specOn(kit, { capabilities: OWN_ASK });
  return { ...spec, owner: { ...spec.owner, channel: 'bot' } };
}

test('TC-kit-task-list-setup-03 the registration of a team whose kit asks the owner its own way has nothing to register and calls no service', async () => {
  const spec = botSpec(loopKit());
  assert.equal(spec.service, undefined);
  const { repo } = mergedTeam(spec);
  const fake = namedSetup();
  const setup = await runSetup(repo, fake.env);
  assert.equal(setup.status, 0, setup.stderr);
  const { body } = fake.model().pulls[0];
  assert.equal(body.includes('### Registering the project in the autopilot service'), false, body);
  const calls = ghCalls(fake.log).length;

  const run = await runRegister(repo, fake.env);

  assert.deepEqual([run.status, run.stderr, run.stdout], [0, '', NOTHING_TO_REGISTER]);
  for (const words of ['register.sh', 'GITHUB_PROJECT=', 'The check, with']) assert.equal(run.stdout.includes(words), false, words);
  assert.deepEqual(ghCalls(fake.log).slice(calls), []);
});
