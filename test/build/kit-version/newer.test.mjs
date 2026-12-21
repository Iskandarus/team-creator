import { HOSTED_LINE, PINNED_TAG, buildAt, describedTree, pinnedTree, proposeAt, versionDescription, versionedKit } from './support.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { TEAM_RECORD } from '../../../edit/record.mjs';
import { CLONE, git, projectWithOrigin, removeTempFolders, sectionOf, specOf } from '../../support.mjs';
import { namedKitEnvironment } from '../../setup/kit-check/named-kit.mjs';
import { changedOn, messagesOn } from '../described-kit/support.mjs';
import { profileWithout, scanFiles } from '../kit-profile/support.mjs';

after(removeTempFolders);

const TEAM = 'docs/workflow/team.md';
const RELAY_DOC = 'docs/workflow/autopilot/relay.md';
const LIST = join(CLONE, 'setup', 'kit-check', 'settings', 'list.mjs');

const listedOn = (repo, standIn) => spawnSync(process.execPath, [LIST, '--target', repo], { cwd: repo, env: namedKitEnvironment(process.env, { standIn }).env, encoding: 'utf8' });

test('TC-kit-describes-itself-01 a team on a newer version names the step and the part its description adds, and nothing of the relay it no longer has', () => {
  const kit = versionedKit({ [PINNED_TAG]: pinnedTree, v15: describedTree(versionDescription()) }, { marked: ['v15'] });
  const { repo } = projectWithOrigin({ gitignore: '.claude/*\n' });
  const spec = specOf('go-cli');

  const built = buildAt(repo, spec, kit.url);
  const proposed = proposeAt(repo, kit.url);

  assert.equal(built.status, 0, built.stderr);
  assert.equal(proposed.status, 0, proposed.stderr);
  const files = new Map(changedOn(repo, 'creator/build-team').filter((path) => path !== TEAM_RECORD).map((path) => [path, git(['show', `creator/build-team:${path}`], repo)]));
  const team = files.get(TEAM);
  const extras = sectionOf(team, 'What else the kit has');
  assert.equal(team.split('note-idea').length, 2);
  assert.equal(extras.split('note-idea').length, 2);
  assert.ok(extras.split('\n').includes(HOSTED_LINE), extras);
  assert.equal(files.has(RELAY_DOC), false);
  const profile = profileWithout(['longRuns']);
  const texts = new Map([...files, ['pull request', proposed.pulls[0].body], ...messagesOn(repo, 'creator/build-team').map((message, index) => [`commit ${index}`, message])]);
  assert.deepEqual(scanFiles(texts, 'longRuns', spec, profile), []);
  assert.ok(files.get('.gitignore').split('\n').includes('!.claude/hooks/'));
  const listed = listedOn(repo, kit.url);
  assert.equal(listed.status, 0, listed.stdout + listed.stderr);
  assert.ok(JSON.parse(listed.stdout).settings.includes('liftedBans'), listed.stdout);
  assert.equal(kit.ran(), false);
});
