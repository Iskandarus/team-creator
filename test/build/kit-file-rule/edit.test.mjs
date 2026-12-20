import { EDIT_BRANCH, TEAM_RECORD, buildAndPropose, bulletsUnder, editSpec, git, mergedProject, recordAt, sectionText, sha256, shown, specOf } from '../../edit/support.mjs';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { removeTempFolders, sectionOf } from '../../support.mjs';

after(removeTempFolders);

const HEADING = 'Kit files';
const EDITED = 'Files the project edited, kept as they are';
const OWNERS_BULLET = '- **Never edit vendor/.** It is synced from upstream.\n';

/** A merged team whose CLAUDE.md and its hash in the record are those of a creator that wrote no section on kit files. */
function teamOfEarlierCreator() {
  const { repo } = mergedProject(specOf('go-cli'));
  const file = join(repo, 'CLAUDE.md');
  const text = readFileSync(file, 'utf8');
  const section = sectionOf(text, HEADING);
  assert.notEqual(section, '', 'the built team has the section');
  const earlier = text.replace(`${section}\n`, '');
  assert.ok(!earlier.includes(HEADING));
  writeFileSync(file, earlier);
  const record = recordAt(repo, 'main');
  record.files['CLAUDE.md'] = sha256(earlier);
  writeFileSync(join(repo, TEAM_RECORD), `${JSON.stringify(record, null, 2)}\n`);
  git(['commit', '-q', '-am', 'Hold the team of an earlier creator'], repo);
  return { repo, file, section, earlier };
}

function edit(repo, spec) {
  const { built, proposed, pulls } = buildAndPropose(repo, spec);
  assert.equal(built.status, 0, built.stderr);
  assert.equal(proposed.status, 0, proposed.stderr);
  return pulls()[0].body;
}

const pathsOn = (repo, ref) => git(['ls-tree', '-r', '--name-only', ref], repo).split('\n');

test('TC-kit-file-rule-04 (a) an edit writes the section into a CLAUDE.md nobody changed, and no file under .claude/rules/', () => {
  const { repo, section } = teamOfEarlierCreator();

  const body = edit(repo, specOf('go-cli'));

  assert.equal(sectionOf(shown(repo, EDIT_BRANCH, 'CLAUDE.md').toString('utf8'), HEADING), section);
  assert.deepEqual(pathsOn(repo, EDIT_BRANCH).filter((path) => path.startsWith('.claude/rules/')), []);
  assert.equal(bulletsUnder(body, EDITED), null);
});

test('TC-kit-file-rule-04 (b) an edit keeps a CLAUDE.md the owner changed and lists the section as not applied', () => {
  const { repo, file, section, earlier } = teamOfEarlierCreator();
  writeFileSync(file, `${earlier}${OWNERS_BULLET}`);
  git(['commit', '-q', '-am', 'Keep vendor/ as upstream has it'], repo);

  const body = edit(repo, editSpec());

  assert.equal(shown(repo, EDIT_BRANCH, 'CLAUDE.md').toString('utf8'), `${earlier}${OWNERS_BULLET}`);
  assert.deepEqual(bulletsUnder(body, EDITED), ['CLAUDE.md']);
  assert.ok(sectionText(body, EDITED).includes(`The section "${HEADING}" was not applied.`), body);
  for (const line of section.split('\n').filter((text) => text.startsWith('- '))) assert.ok(body.includes(`+${line}`), line);
});
