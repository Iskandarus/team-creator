import { KIT_TOML, configKit, configProfile, configSpec, noKit } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { buildOn, commitFiles, loopOf, mergedTeam, proposeOn } from '../described-kit/support.mjs';
import { editCommits } from '../../../build/render/kit/commits.mjs';
import { validProfile } from '../../../setup/kit-check/profile/format.mjs';
import { EDIT_BRANCH, editSpec, recordAt, sectionText, shown } from '../../edit/support.mjs';
import { git, removeTempFolders } from '../../support.mjs';

after(removeTempFolders);

const FILE = 'loop/config.toml';
const FROM = { from: 'templates/config.toml' };

/** The owner's new answers on `spec`: a role and a rule more, and files of at most 300 lines. */
const newAnswers = (spec) => ({ ...editSpec(spec), form: { maxFileLines: 300 } });

/** Builds and proposes the edit `spec` on `repo`, both with exit 0; the answer and the pull request. */
function edited(repo, spec) {
  const built = buildOn(repo, spec);
  const proposed = proposeOn(repo);
  assert.equal(built.status, 0, built.stderr);
  assert.equal(proposed.status, 0, proposed.stderr);
  return { answer: JSON.parse(built.stdout), pull: proposed.pulls[0] };
}

const textAt = (repo, ref) => shown(repo, ref, FILE).toString('utf8');

test('TC-kit-config-file-03 an edit rewrites the configuration of the kit the project left as the creator wrote it', () => {
  const kit = configKit({ 'templates/config.toml': KIT_TOML });
  const spec = configSpec(kit, FROM, 17);
  const { repo } = mergedTeam(spec);

  edited(repo, newAnswers(spec));

  const text = textAt(repo, EDIT_BRANCH);
  assert.deepEqual([text.includes('\nlines = 300\n'), text.includes('\nmodel = "opus"\n'), textAt(repo, 'main').includes('\nlines = 350\n')], [true, true, true]);
  assert.equal(git(['log', '-1', '--format=%s', `main..${EDIT_BRANCH}`, '--', FILE], repo), 'Update the configuration of the kit');
});

test('TC-kit-config-file-03 an edit keeps the configuration the project changed, names the fields it would set and reads the board from it', () => {
  const kit = configKit({ 'templates/config.toml': KIT_TOML });
  const spec = configSpec(kit, FROM);
  const { repo } = mergedTeam(spec);
  const own = `${textAt(repo, 'main').replace('model = "opus"', 'model = "sonnet"')}\n[tracker]\nboard = 17\n`;
  commitFiles(repo, { [FILE]: own }, 'Run the loop on sonnet on board 17');

  const { answer, pull } = edited(repo, newAnswers(spec));

  const kept = sectionText(pull.body, 'Files the project edited, kept as they are');
  assert.deepEqual([textAt(repo, EDIT_BRANCH), answer.kept.includes(FILE)], [own, true]);
  assert.ok(kept.includes(`- \`${FILE}\` (its bytes on main are not what the creator wrote): kept whole. The fields the creator would set:\n  - \`limits.lines\`: \`300\``), pull.body);
  assert.deepEqual(kept.split('\n').filter((line) => /^\s+- `model`/.test(line)), []);
  assert.equal(recordAt(repo, EDIT_BRANCH).spec.project.board.number, 17);
});

test('the commit of an edit removes the earlier configuration of a corrected profile, whatever other group there is', () => {
  const profile = (file) => validProfile(configProfile(noKit(), file));
  const groupOf = (commits, path) => commits.find(({ paths }) => paths.includes(path));
  const moved = editCommits(profile({ path: 'kit/config.toml' }), [FILE], ['kit/config.toml', FILE]);
  const removed = editCommits(validProfile(loopOf(noKit())), [FILE], [FILE]);

  assert.deepEqual([groupOf(moved, FILE).paths, groupOf(moved, FILE).message.split('\n')[0]], [['kit/config.toml', FILE], 'Move the configuration of the kit']);
  assert.deepEqual([groupOf(removed, FILE).paths, groupOf(removed, FILE).message.split('\n')[0]], [[FILE], 'Remove the configuration of the kit']);
});

/** `spec` with the board number `number`. */
const onBoard = (spec, number) => ({ ...spec, project: { ...spec.project, board: { ...spec.project.board, number } } });

/** A team built and merged on a kit whose starting text holds `board = <placeholder>` under `[tracker]`, from a spec with no board number. */
function placeholderTeam(placeholder) {
  const kit = configKit({ 'templates/config.toml': `${KIT_TOML}\n[tracker]\nboard = ${placeholder}\n` });
  const spec = configSpec(kit, FROM);
  return { spec, repo: mergedTeam(spec).repo };
}

test('TC-kit-config-file-07 the placeholder board 0 of the starting text is no board, and the owner answer sets one', () => {
  const none = placeholderTeam(0);
  const given = placeholderTeam(0);

  edited(none.repo, newAnswers(none.spec));
  edited(given.repo, onBoard(newAnswers(given.spec), 17));

  assert.deepEqual([textAt(none.repo, EDIT_BRANCH).includes('\n[tracker]\nboard = 0\n'), recordAt(none.repo, EDIT_BRANCH).spec.project.board.number], [true, undefined]);
  assert.deepEqual([textAt(given.repo, EDIT_BRANCH).includes('\n[tracker]\nboard = 17\n'), recordAt(given.repo, EDIT_BRANCH).spec.project.board.number], [true, 17]);
});

test('TC-kit-config-file-07 the placeholder board 1 of the starting text gives way to the owner answer', () => {
  const { spec, repo } = placeholderTeam(1);

  edited(repo, onBoard(newAnswers(spec), 17));

  assert.deepEqual([textAt(repo, EDIT_BRANCH).includes('\n[tracker]\nboard = 17\n'), recordAt(repo, EDIT_BRANCH).spec.project.board.number], [true, 17]);
});

test('TC-kit-config-file-07 a board number the project wrote after the build is the board of the team', () => {
  const { spec, repo } = placeholderTeam(1);
  commitFiles(repo, { [FILE]: textAt(repo, 'main').replace('board = 1', 'board = 23') }, 'Run the loop on board 23');

  edited(repo, newAnswers(spec));

  assert.equal(recordAt(repo, EDIT_BRANCH).spec.project.board.number, 23);
});
