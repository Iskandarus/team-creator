import { git, projectWithOrigin, removeTempFolders } from '../../../support.mjs';
import assert from 'node:assert/strict';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { EDIT_BRANCH, TEAM_RECORD, bulletsUnder, recordAt, sectionText, sha256, shown } from '../../../edit/support.mjs';
import { buildOn, commitFiles } from '../../described-kit/support.mjs';
import { UI, lantern } from '../agents/support.mjs';
import { UX } from '../support.mjs';
import { ANDROID, RULES, WEB, edited, lanternPlus, passed, stub, uiTeam } from './support.mjs';

after(removeTempFolders);

const KEPT = 'Files the project edited, kept as they are';
const NOTHING = "The creator's new version changes nothing in it.";
const NO_HASH = "the creator's record holds no hash for it";
const OWN = '# Our own rules\n\nNo screen without a way back.\n';
const PAGES = [RULES, ANDROID, WEB];

/** The spec UI on the kit of `profile` with another third scenario. */
function changed(profile = lantern()) {
  const spec = UI(profile);
  return { ...spec, ux: { ...spec.ux, scenarios: [UX.scenarios[0], UX.scenarios[1], 'The organiser invites a member'] } };
}

function withoutUi() {
  const { ux, ...spec } = UI(lantern());
  return { ...spec, ui: false };
}

function push(repo, message) {
  git(['commit', '-q', '-am', message], repo);
  git(['push', '-q', 'origin', 'main'], repo);
}

/** A merged team whose project wrote a rule and a way to check android. */
function learnedTeam() {
  const { repo } = uiTeam();
  appendFileSync(join(repo, RULES), '\nRule: A vote can be taken back.\n');
  const page = join(repo, ANDROID);
  writeFileSync(page, readFileSync(page, 'utf8').replace(stub('android'), 'Install the build on a phone and go through the vote.'));
  push(repo, 'Write down what the vote taught us');
  return repo;
}

const sameAsMain = (repo, path) => assert.deepEqual(shown(repo, EDIT_BRANCH, path), shown(repo, 'main', path), path);
const absent = (repo, path) => assert.equal(shown(repo, EDIT_BRANCH, path), null, path);

const lineOn = (body, path) => sectionText(body, KEPT).split('\n').find((line) => line.startsWith(`- \`${path}\``));

before(() => uiTeam());

test('TC-ux-learned-rules-04 an edit keeps the learned rules and the way the project wrote, and names both', () => {
  const repo = learnedTeam();

  const { body } = edited(repo, changed());

  for (const path of [RULES, ANDROID]) {
    sameAsMain(repo, path);
    assert.ok(lineOn(body, path)?.endsWith(NOTHING), body);
  }
});

test('TC-ux-learned-rules-04 an edit to a project with no UI keeps the changed files and removes the untouched page', () => {
  const repo = learnedTeam();

  const { body } = edited(repo, withoutUi());

  for (const path of [RULES, ANDROID]) sameAsMain(repo, path);
  absent(repo, WEB);
  assert.deepEqual(bulletsUnder(body, KEPT).sort(), [ANDROID, RULES]);
});

test('TC-ux-learned-rules-04 an edit on a kit that now declares a way for the web removes the untouched page alone', () => {
  const repo = learnedTeam();

  edited(repo, changed(lanternPlus()));

  absent(repo, WEB);
  sameAsMain(repo, ANDROID);
});

test('TC-ux-learned-rules-04 an edit does not add again the learned rules the project removed', () => {
  const { repo } = uiTeam();
  git(['rm', '-q', RULES], repo);
  push(repo, 'Drop the learned rules');

  edited(repo, changed());

  absent(repo, RULES);
});

/** A merged team of a creator that knew none of the pages: neither the files nor their hashes, with `files` of the project's own. */
function earlierTeam(files = {}) {
  const { repo } = uiTeam();
  const record = recordAt(repo, 'main');
  for (const path of PAGES) delete record.files[path];
  git(['rm', '-q', ...PAGES], repo);
  writeFileSync(join(repo, TEAM_RECORD), `${JSON.stringify(record, null, 2)}\n`);
  push(repo, 'Hold the team of an earlier creator');
  if (Object.keys(files).length > 0) commitFiles(repo, files, 'Write down our own rules');
  return repo;
}

test('TC-ux-learned-rules-04 an edit of a team from before these files adds all three', () => {
  const repo = earlierTeam();

  edited(repo, changed());

  const { files } = recordAt(repo, EDIT_BRANCH);
  for (const path of PAGES) assert.equal(files[path], sha256(shown(repo, EDIT_BRANCH, path)), path);
});

test('TC-ux-learned-rules-04 an edit of such a team keeps the rules the project wrote itself and says why', () => {
  const repo = earlierTeam({ [RULES]: OWN });

  const { body } = edited(repo, changed());

  assert.equal(shown(repo, EDIT_BRANCH, RULES).toString('utf8'), OWN);
  assert.ok(lineOn(body, RULES)?.includes(NO_HASH), body);
  assert.notEqual(shown(repo, EDIT_BRANCH, ANDROID), null);
});

test('TC-ux-learned-rules-04 a first build keeps the pages the project already tracks, with no hash', () => {
  const { repo } = projectWithOrigin();
  const own = { [RULES]: OWN, [ANDROID]: '# Our phones\n' };
  commitFiles(repo, own, 'Write down our own rules');

  const { kept } = JSON.parse(passed(buildOn(repo, UI(lantern()))).stdout);

  assert.deepEqual(kept.filter((path) => path.startsWith('docs/ux/')).sort(), [ANDROID, RULES]);
  const { files } = JSON.parse(readFileSync(join(repo, TEAM_RECORD), 'utf8'));
  for (const [path, text] of Object.entries(own)) assert.deepEqual([files[path], readFileSync(join(repo, path), 'utf8')], [undefined, text], path);
  assert.equal(typeof files[WEB], 'string');
});
