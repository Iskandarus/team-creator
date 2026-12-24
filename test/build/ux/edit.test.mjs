import { git, removeTempFolders } from '../../support.mjs';
import { PROFILE, UX, uiSpec } from './support.mjs';
import { EDIT_BRANCH, buildAndPropose, bulletsUnder, mergedProject, recordAt, shown } from '../../edit/support.mjs';
import assert from 'node:assert/strict';
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';

after(removeTempFolders);

const INVITES = 'The organiser invites a member';
const changedSpec = () => uiSpec({ ...UX, scenarios: [UX.scenarios[0], UX.scenarios[1], INVITES] });
const noUi = () => ({ ...Object.fromEntries(Object.entries(uiSpec()).filter(([key]) => key !== 'ux')), ui: false });

const OWNER = {
  untouched: () => {},
  edited: (repo) => {
    appendFileSync(join(repo, PROFILE), '\nThe owner\'s own line.\n');
    git(['commit', '-q', '-am', 'Say more about the users'], repo);
  },
  removed: (repo) => {
    git(['rm', '-q', PROFILE], repo);
    git(['commit', '-q', '-m', 'Drop the profile'], repo);
  },
};

function edited(owner, spec) {
  const { repo } = mergedProject(uiSpec());
  OWNER[owner](repo);
  git(['push', '-q', 'origin', 'main'], repo);
  const { built, proposed, pulls } = buildAndPropose(repo, spec);
  assert.equal(built.status, 0, built.stderr);
  assert.equal(proposed.status, 0, proposed.stderr);
  return { repo, body: pulls()[0].body };
}

test('TC-ux-profile-05 an edit writes the new scenario into an untouched profile', () => {
  const { repo } = edited('untouched', changedSpec());

  assert.ok(shown(repo, EDIT_BRANCH, PROFILE).toString('utf8').includes(`3. ${INVITES}\n`));
  assert.deepEqual(recordAt(repo, EDIT_BRANCH).spec.ux.scenarios[2], INVITES);
});

test('TC-ux-profile-05 an edit keeps a profile the owner edited and names it', () => {
  const { repo, body } = edited('edited', changedSpec());

  assert.deepEqual(shown(repo, EDIT_BRANCH, PROFILE), shown(repo, 'main', PROFILE));
  assert.ok(bulletsUnder(body, 'Files the project edited, kept as they are').includes(PROFILE), body);
});

test('TC-ux-profile-05 an edit does not add again a profile the owner removed', () => {
  const { repo } = edited('removed', changedSpec());

  assert.equal(shown(repo, EDIT_BRANCH, PROFILE), null);
});

test('TC-ux-profile-05 an edit to a project with no UI removes an untouched profile', () => {
  const { repo } = edited('untouched', noUi());

  assert.equal(shown(repo, EDIT_BRANCH, PROFILE), null);
  assert.equal(git(['log', '--format=%s', `main..${EDIT_BRANCH}`, '--', PROFILE], repo), 'Update the workflow docs of the team');
});

test('TC-ux-profile-05 an edit to a project with no UI keeps a profile the owner edited', () => {
  const { repo } = edited('edited', noUi());

  assert.deepEqual(shown(repo, EDIT_BRANCH, PROFILE), shown(repo, 'main', PROFILE));
});
