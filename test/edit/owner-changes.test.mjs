import { EDIT_BRANCH, buildAndPropose, bulletsUnder, editSpec, git, mergedProject, recordAt, sectionText, sha256, shown, specOf } from './support.mjs';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { releaseSource, runSetup, setupEnvironment, specWithoutBoard } from '../setup/support.mjs';
import { removeTempFolders } from '../support.mjs';

after(removeTempFolders);

const CONFIG = 'autopilot.config.json';
const EDITED = 'Files the project edited, kept as they are';
const RELAY = 'docs/workflow/autopilot/relay.md';
const DOCS_AGENT = '.claude/agents/docs.md';

function proposedEdit(repo, spec) {
  const { built, proposed, pulls } = buildAndPropose(repo, spec);
  assert.equal(built.status, 0, built.stderr);
  assert.equal(proposed.status, 0, proposed.stderr);
  const [pull] = pulls();
  return pull.body;
}

const withoutDocs = () => {
  const { docs, ...roles } = specOf('go-cli').roles;
  assert.ok(docs !== undefined, 'the spec has no role docs');
  return { ...specOf('go-cli'), roles };
};

test('TC-creator-edit-mode-04 (a) after the setup merged board 7 the config is the creator own: rewritten with the new role on board 7, not listed as edited', async () => {
  const { repo } = mergedProject(specWithoutBoard('go-cli'));
  const fake = setupEnvironment({}, { CSVTIDY_AUTOPILOT_URL: '', CSVTIDY_AUTOPILOT_TOKEN: '' });
  const setup = await runSetup(repo, fake.env, ['--from', releaseSource('v1').url]);
  assert.equal(setup.status, 0, setup.stderr);
  git(['merge', '-q', '--ff-only', 'creator/setup-kit'], repo);
  git(['branch', '-q', '-D', 'creator/setup-kit'], repo);
  const onMain = shown(repo, 'main', CONFIG);
  assert.equal(JSON.parse(onMain).project.number, 7);
  assert.equal(recordAt(repo, 'main').files[CONFIG], sha256(onMain));

  const body = proposedEdit(repo, editSpec());

  const config = JSON.parse(shown(repo, EDIT_BRANCH, CONFIG));
  assert.ok('web' in config.roles);
  assert.equal(config.project.number, 7);
  assert.equal(recordAt(repo, EDIT_BRANCH).files[CONFIG], sha256(shown(repo, EDIT_BRANCH, CONFIG)));
  assert.ok(!(bulletsUnder(body, EDITED) ?? []).includes(CONFIG), body);
});

test('TC-creator-edit-mode-04 (b) a team file the project removed is not added again and is listed as removed', () => {
  const { repo } = mergedProject(specOf('go-cli'));
  git(['rm', '-q', RELAY], repo);
  git(['commit', '-q', '-m', 'Run without the relay'], repo);

  const body = proposedEdit(repo, editSpec());

  assert.equal(shown(repo, EDIT_BRANCH, RELAY), null);
  assert.deepEqual(bulletsUnder(body, 'Files the project removed, not added again'), [RELAY]);
  assert.ok(typeof recordAt(repo, EDIT_BRANCH).files[RELAY] === 'string');
});

test('TC-creator-edit-mode-04 (c) a dropped role keeps the agent the project edited and lists it as edited', () => {
  const { repo } = mergedProject(specOf('go-cli'));
  writeFileSync(join(repo, DOCS_AGENT), `${readFileSync(join(repo, DOCS_AGENT), 'utf8')}\nA line the project added.\n`);
  git(['commit', '-q', '-am', 'Tell the docs writer one more thing'], repo);

  const body = proposedEdit(repo, withoutDocs());

  assert.deepEqual(shown(repo, EDIT_BRANCH, DOCS_AGENT), shown(repo, 'main', DOCS_AGENT));
  assert.ok(bulletsUnder(body, EDITED).includes(DOCS_AGENT), body);
});

test('TC-creator-edit-mode-04 (c) a dropped role whose agent the project left as written removes it and names the role', () => {
  const { repo } = mergedProject(specOf('go-cli'));

  const body = proposedEdit(repo, withoutDocs());

  assert.ok(git(['diff', '--name-status', `main...${EDIT_BRANCH}`], repo).split('\n').includes(`D\t${DOCS_AGENT}`));
  assert.match(sectionText(body, 'Roles the new spec drops'), /^- `docs`: .*removed/m);
  assert.ok(!(DOCS_AGENT in recordAt(repo, EDIT_BRANCH).files));
});
