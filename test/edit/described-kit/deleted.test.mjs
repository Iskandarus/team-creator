import { EDIT_BRANCH, bulletsUnder, git, shown, specOf } from '../support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { editCommits } from '../../../build/render/kit/commits.mjs';
import { validProfile } from '../../../setup/kit-check/profile/format.mjs';
import { buildOn, forkSpec, mergedTeam, proposeOn } from '../../build/described-kit/support.mjs';
import { forkKit } from '../../setup/kit-check/named-kit.mjs';
import { shippedProfile } from '../../setup/kit-profile/support.mjs';
import { removeTempFolders } from '../../support.mjs';

after(removeTempFolders);

const CONFIG = 'autopilot.config.json';
const SERVER = '.mcp.json';
const SECTION = 'Files of the team the new spec no longer has';
const BY_SKILL = { start: { commands: [{ run: '/autopilot', held: '.claude/skills/autopilot/SKILL.md' }] } };
const NO_CONFIG = { ...BY_SKILL, config: 'lacks', formCheck: 'lacks' };

let fork;
const forkOnce = () => (fork ??= forkKit());

const withoutDocs = ({ roles: { docs, ...roles }, ...spec }) => ({ ...spec, roles });

/** The edit `next` proposed on a team of `spec`: what the build deleted, the description, and the heading of the commit of a path. */
function editOf(spec, next) {
  const { repo } = mergedTeam(spec);
  const built = buildOn(repo, next);
  const proposed = proposeOn(repo);
  assert.deepEqual([built.status, proposed.status], [0, 0], `${built.stderr}${proposed.stderr}`);
  const { body } = proposed.pulls[0];
  return { repo, body, deleted: JSON.parse(built.stdout).deleted, subjectOf: (path) => git(['log', '-1', '--format=%s', `main..${EDIT_BRANCH}`, '--', path], repo) };
}

test('TC-described-kit-12 an edit that removes the configuration says so in its description and in the heading of its commit', () => {
  const { repo, body, deleted, subjectOf } = editOf(forkSpec(forkOnce()), forkSpec(forkOnce(), NO_CONFIG));

  assert.deepEqual([deleted, bulletsUnder(body, SECTION)], [[CONFIG], [CONFIG]]);
  assert.deepEqual([shown(repo, EDIT_BRANCH, CONFIG), subjectOf(CONFIG), subjectOf(SERVER)], [null, 'Remove the autopilot kit configuration', '']);
});

test('TC-described-kit-12 a roadmap server changed in the commit that removes the configuration stands beside it, and a dropped role is named once', () => {
  const service = { urlVariable: 'CSVTIDY_NEW_URL', tokenVariable: 'CSVTIDY_NEW_TOKEN' };

  const { body, deleted, subjectOf } = editOf(forkSpec(forkOnce()), withoutDocs({ ...forkSpec(forkOnce(), NO_CONFIG), service }));

  assert.deepEqual([deleted.sort(), bulletsUnder(body, SECTION)], [['.claude/agents/docs.md', CONFIG], [CONFIG]]);
  assert.deepEqual([CONFIG, SERVER].map(subjectOf), Array(2).fill('Remove the autopilot kit configuration and update the roadmap server'));
  assert.equal(body.split('`.claude/agents/docs.md`').length, 2);
});

test('TC-described-kit-12 a guide a corrected profile gives no reason for is named as removed', () => {
  const guide = 'docs/workflow/autopilot/run-journal.md';

  const { body, deleted } = editOf(forkSpec(forkOnce()), forkSpec(forkOnce(), { journal: 'lacks' }));

  assert.deepEqual([deleted, bulletsUnder(body, SECTION)], [[guide], [guide]]);
});

test('TC-described-kit-12 an edit that removes the agent of a dropped role alone keeps its description and its headings', () => {
  const spec = specOf('go-cli');

  const { body, deleted, subjectOf } = editOf(spec, withoutDocs(spec));

  assert.deepEqual(deleted, ['.claude/agents/docs.md']);
  assert.deepEqual(body.split('\n').filter((line) => line.startsWith('#')), ['## What changed', '### The roles', '### Roles the new spec drops', '## Why', '## How verified', '## Next']);
  assert.equal(subjectOf(CONFIG), 'Update the autopilot kit configuration and the roadmap server');
});

test('the commit of the configuration files is headed by what went and what stays', () => {
  const profile = validProfile(shippedProfile());
  const headed = (deleted, changed) => editCommits(profile, deleted, changed).find(({ paths }) => paths.includes(CONFIG)).message.split('\n')[0];

  assert.equal(headed([SERVER], [SERVER]), 'Remove the roadmap server');
  assert.equal(headed([SERVER], [SERVER, CONFIG]), 'Remove the roadmap server and update the autopilot kit configuration');
  assert.equal(headed([CONFIG, SERVER], [CONFIG, SERVER]), 'Remove the autopilot kit configuration and the roadmap server');
  assert.equal(headed(['docs/workflow/autopilot/relay.md'], [CONFIG]), 'Update the autopilot kit configuration and the roadmap server');
});
