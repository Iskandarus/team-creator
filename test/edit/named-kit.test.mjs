import { FORK_NOTES_LINE, FORK_TEMPLATE_LINE, TEMPLATE_SEEDS, TEST_CASES, creatorFolder, forkKit, mergedNamedProject, moveForkTag, pinnedSeed, runNamedBuild, seedAt, statusOf } from '../setup/kit-check/named-kit.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { removeTempFolders, specOf, tempFolder } from '../support.mjs';
import { TEAM_RECORD } from './support.mjs';

after(removeTempFolders);

const RELEASES = { title: 'Releases', bullets: ['A release is a tag v<major>.<minor>.<patch> on main.'] };

const bytesOf = (path) => (existsSync(path) ? readFileSync(path) : null);

function stateOf(repo) {
  const creator = join(creatorFolder(repo), 'creator');
  return { status: statusOf(repo), record: bytesOf(join(repo, TEAM_RECORD)), result: bytesOf(join(creator, 'build-result.json')), spec: bytesOf(join(creator, 'team-spec.json')) };
}

test('TC-named-kit-build-05 the edit of a team on a named kit writes that kit seeds again, and a kit gone unfit stops it before any write', () => {
  const kit = forkKit();
  const spec = { ...specOf('go-cli'), kit: { source: kit.url, ref: 'v3' } };
  const { repo } = mergedNamedProject(spec);
  const edited = { ...spec, rules: [...spec.rules, RELEASES] };

  const first = runNamedBuild(edited, repo);

  assert.equal(first.status, 0, first.stderr);
  const answer = JSON.parse(first.stdout);
  assert.equal(answer.mode, 'edit');
  for (const path of [...TEMPLATE_SEEDS, TEST_CASES]) assert.ok(answer.written.includes(path), path);
  for (const path of TEMPLATE_SEEDS) assert.deepEqual(readFileSync(join(repo, path)), seedAt(kit.bare, 'v3', path), path);
  const template = readFileSync(join(repo, '.github/pull_request_template.md'), 'utf8');
  assert.ok(template.endsWith(`${FORK_TEMPLATE_LINE}\n`));
  assert.notEqual(template, pinnedSeed('.github/pull_request_template.md'));
  const testCases = readFileSync(join(repo, TEST_CASES), 'utf8');
  assert.ok(testCases.endsWith(`${FORK_NOTES_LINE}\n`), testCases.slice(-200));
  assert.deepEqual(first.left, []);

  const marker = join(tempFolder('named-kit-marker-'), 'marker');
  moveForkTag(kit, marker);
  const before = stateOf(repo);

  const second = runNamedBuild(edited, repo);

  assert.equal(second.status, 1, second.stdout + second.stderr);
  assert.equal(second.stdout, '');
  assert.equal(second.stderr, `the kit at v3 of ${kit.url} is not fit to build a team, and nothing was written; it lacks:\n- scripts/autopilot/relay.mjs\n`);
  assert.equal(existsSync(marker), false);
  assert.deepEqual(stateOf(repo), before);
  assert.deepEqual(second.left, []);
});
