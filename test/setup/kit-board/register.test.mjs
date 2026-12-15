import { CHECK_HEADING, FORK_CONFIG, SET_WORDS, STAYS_EMPTY, UNSET, callsStarting, fieldsOf, forkBoardSpec, registeringLines } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { buildOn, commitFiles, goProject, mergedTeam, proposeOn } from '../../build/described-kit/support.mjs';
import { git, removeTempFolders } from '../../support.mjs';
import { forkKit } from '../kit-check/named-kit.mjs';
import { namedSetup } from '../named-kit/support.mjs';
import { ghCalls, lines, runRegister, runSetup } from '../support.mjs';

after(removeTempFolders);

const CREATES = "the creator's setup creates it after the merge";

/** Gives the project `repo` an MCP file of its own, as the fork of TC-copied-kit-setup-01 (c) needs, since its installer fills none without the default loader. */
const addMcpServers = (repo) => commitFiles(repo, { '.mcp.json': '{}\n' }, 'Add the MCP servers');

/** What register printed for `repo`, line by line, with its stderr and its exit code. */
async function registered(repo, env) {
  const run = await runRegister(repo, env);
  return { status: run.status, stderr: run.stderr, said: lines(run.stdout) };
}

test('TC-kit-board-setup-03 the block of a kit that keeps its board number in its own configuration names the board the setup made', async () => {
  const kit = forkKit();
  const { repo } = mergedTeam(forkBoardSpec(kit, FORK_CONFIG));
  addMcpServers(repo);
  const fake = namedSetup();

  const setup = await runSetup(repo, fake.env);

  assert.equal(setup.status, 0, setup.stderr);
  const calls = ghCalls(fake.log);
  assert.deepEqual(callsStarting(calls, 'project create', 'project link'), ['project create --owner example --title csvtidy --format json', 'project link 7 --owner example --repo example/csvtidy']);
  assert.deepEqual(fieldsOf(fake.model(), 7), [['Status', ['Todo', 'Doing', 'Done']]]);
  assert.ok(lines(setup.stdout).includes(SET_WORDS), setup.stdout);
  const block = registeringLines(fake.model().pulls[0].body);
  assert.ok(block.includes('GITHUB_PROJECT=7 \\'), block.join('\n'));
  assert.equal(block.some((line) => line.startsWith('`GITHUB_PROJECT` is empty')), false, block.join('\n'));

  const run = await registered(repo, fake.env);

  assert.equal(run.status, 1, run.stderr);
  assert.equal(run.said[0], 'Register csvtidy in the autopilot service, on board 7:');
  assert.ok(run.said.includes('GITHUB_PROJECT=7 \\'), run.said.join('\n'));
  assert.equal(run.said[run.said.indexOf(CHECK_HEADING) + 1], UNSET);
});

test('TC-kit-board-setup-04 the block of a kit that keeps its board its own way leaves GITHUB_PROJECT empty and says why', async () => {
  const kit = forkKit();
  const project = goProject();
  const { repo } = project;
  const built = buildOn(repo, forkBoardSpec(kit));
  assert.equal(built.status, 0, built.stderr);
  const proposed = proposeOn(repo);
  assert.equal(proposed.status, 0, proposed.stderr);
  git(['merge', '-q', '--ff-only', 'creator/build-team'], repo);
  git(['branch', '-q', '-D', 'creator/build-team'], repo);
  git(['push', '-q', 'origin', 'main'], repo);
  addMcpServers(repo);
  const fake = namedSetup();

  const setup = await runSetup(repo, fake.env);

  assert.equal(setup.status, 0, setup.stderr);
  assert.deepEqual(callsStarting(ghCalls(fake.log), 'project'), []);
  for (const body of [proposed.pulls[0].body, fake.model().pulls[0].body]) {
    const block = registeringLines(body);
    assert.ok(block.includes('GITHUB_PROJECT= \\'), block.join('\n'));
    assert.ok(block.includes(STAYS_EMPTY), block.join('\n'));
    assert.equal(body.includes(CREATES), false, body);
  }

  const run = await registered(repo, fake.env);

  assert.equal(run.status, 1, run.stderr);
  assert.equal(run.stderr.includes('The board does not exist yet'), false, run.stderr);
  assert.equal(run.said[0], 'Register csvtidy in the autopilot service:');
  assert.ok(run.said.includes('GITHUB_PROJECT= \\'), run.said.join('\n'));
  assert.ok(run.said.includes(STAYS_EMPTY), run.said.join('\n'));
  assert.equal(run.said[run.said.indexOf(CHECK_HEADING) + 1], UNSET);
});
