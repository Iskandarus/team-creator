import { callsOf, mergedOn } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { commitFiles, forkSpec, loopSpec, mergedTeam } from '../../build/described-kit/support.mjs';
import { git, removeTempFolders, specOf } from '../../support.mjs';
import { RELAY, forkKit } from '../kit-check/named-kit.mjs';
import { PINNED_TAG } from '../kit-check/support.mjs';
import { KEYS, shippedProfile } from '../kit-profile/support.mjs';
import { BRANCH, LOCK, STATIC_CHECK_LINE, namedSetup, onBranch } from '../named-kit/support.mjs';
import { ghCalls, lines, releaseSource, runSetup, statusesOnBoard } from '../support.mjs';

after(removeTempFolders);

const OWNERS_KIT = 'https://github.com/Iskandarus/autopilot-kit.git';
const BOARD_TITLE = 'Install the autopilot kit and point it at the board';
const LACKING = Object.fromEntries(KEYS.filter((key) => key !== 'start' && key !== 'tasks').map((key) => [key, 'lacks']));
const COMMITS = ['Point the autopilot at the board, project 7', `Install the autopilot kit at ${PINNED_TAG} with its lock`];

/** Sets up `spec` merged with the default kit's address sent to the stand-in `source`; answers what the setup left. */
async function setUpOn(spec, source) {
  const { repo } = mergedOn(spec, source.url);
  const fake = namedSetup({ standIn: source.url });
  const run = await runSetup(repo, fake.env);
  assert.equal(run.status, 0, run.stderr);
  return {
    commits: git(['log', '--reverse', '--format=%s', `main..${BRANCH}`], repo).split('\n'),
    changed: git(['diff', '--name-only', 'main', BRANCH], repo).split('\n').sort(),
    calls: callsOf(ghCalls(fake.log)),
    cards: statusesOnBoard(fake.model()),
    body: fake.model().pulls[0].body,
    title: fake.model().pulls[0].title,
  };
}

test('TC-copied-kit-setup-01 (a) the shipped profile given inline sets the default kit up as a spec with no kit does', async () => {
  const source = releaseSource(PINNED_TAG);
  const described = { ...specOf('go-cli'), kit: { source: OWNERS_KIT, ref: PINNED_TAG, profile: shippedProfile() } };

  const named = await setUpOn(described, source);
  const plain = await setUpOn(specOf('go-cli'), source);

  assert.deepEqual(named.commits, COMMITS);
  assert.deepEqual(plain.commits, COMMITS);
  assert.deepEqual(named.changed, plain.changed);
  assert.deepEqual(named.calls, plain.calls);
  assert.deepEqual(named.cards, [[1, 'Todo'], [2, 'Todo'], [3, 'Todo']]);
  assert.deepEqual(plain.cards, named.cards);
  assert.equal(named.body.includes(STATIC_CHECK_LINE), false, named.body);
  assert.deepEqual([named.title, plain.title], [BOARD_TITLE, BOARD_TITLE]);
});

test('TC-copied-kit-setup-01 (b) a fork described with install.way manifest is installed from its checked snapshot against its profile', async () => {
  const kit = forkKit((tree) => tree.remove(RELAY));
  const project = mergedTeam(forkSpec(kit, { longRuns: 'lacks' }));
  const fake = namedSetup();

  const run = await runSetup(project.repo, fake.env);

  assert.equal(run.status, 0, run.stderr);
  const lock = JSON.parse(onBranch(project.repo, LOCK));
  assert.deepEqual([lock.source, lock.tag, lock.commit], [kit.url, 'v3', git(['rev-parse', 'v3^{commit}'], kit.bare)]);
  assert.equal('scripts/autopilot/relay.mjs' in lock.files, false);
  const { body } = fake.model().pulls[0];
  assert.ok(body.includes(`- ${STATIC_CHECK_LINE} at \`${kit.commit}\` before any of its code ran, and the lock holds that commit.`), body);
});

test('TC-copied-kit-setup-01 (c) a fork described with install.way manifest and no board gets a pull request whose title names no board', async () => {
  const kit = forkKit((tree) => tree.remove(RELAY));
  const project = mergedTeam(loopSpec(forkSpec(kit, { ...LACKING, start: { commands: [{ run: '/autopilot', held: '.claude/skills/autopilot/SKILL.md' }] } }).kit));
  commitFiles(project.repo, { '.mcp.json': '{}\n' }, 'Add the MCP servers');
  const fake = namedSetup();

  const run = await runSetup(project.repo, fake.env);

  assert.equal(run.status, 0, run.stderr);
  assert.ok(lines(run.stdout).includes('The kit has no board: the setup makes none.'), run.stdout);
  assert.equal(git(['rev-list', '--count', `main..${BRANCH}`], project.repo), '1');
  assert.equal(fake.model().pulls[0].title, 'Install the autopilot kit');
});
