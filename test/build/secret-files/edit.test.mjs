import { EDIT_BRANCH, TEAM_RECORD, buildAndPropose, bulletsUnder, git, mergedProject, recordAt, sectionText, sha256, shown } from '../../edit/support.mjs';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { removeTempFolders, sectionOf } from '../../support.mjs';
import { AGENTS, SECTION, SETTINGS, sectionSaying, withSecrets } from './support.mjs';

after(removeTempFolders);

const SPEC = withSecrets(['config/local.env']);
const SAID = sectionSaying('`config/local.env`');
const RULES = ['Read(/config/local.env)', 'Read(//**/csvtidy-wt/*/config/local.env)'];
const EDITED = 'Files the project edited, kept as they are';
const CORE = '.claude/agents/core.md';

const asSettings = (value) => `${JSON.stringify(value, null, 2)}\n`;

function withoutRules(text) {
  const settings = JSON.parse(text);
  settings.permissions.deny = settings.permissions.deny.filter((entry) => !RULES.includes(entry));
  return asSettings(settings);
}

/** A merged team whose agents, settings and hashes in the record are those of a creator that wrote no protection of the files with secrets. */
function unprotectedTeam() {
  const { repo } = mergedProject(SPEC);
  const record = recordAt(repo, 'main');
  for (const path of [...AGENTS, SETTINGS]) {
    const text = readFileSync(join(repo, path), 'utf8');
    const earlier = path === SETTINGS ? withoutRules(text) : text.replace(`${SAID}\n\n`, '');
    assert.notEqual(earlier, text, `${path} has the protection`);
    writeFileSync(join(repo, path), earlier);
    record.files[path] = sha256(earlier);
  }
  writeFileSync(join(repo, TEAM_RECORD), `${JSON.stringify(record, null, 2)}\n`);
  git(['commit', '-q', '-am', 'Hold the team of an earlier creator'], repo);
  return repo;
}

function editedBody(repo) {
  const { built, proposed, pulls } = buildAndPropose(repo, SPEC);
  assert.deepEqual([built.status, proposed.status], [0, 0], `${built.stderr}${proposed.stderr}`);
  return pulls()[0].body;
}

const onEdit = (repo, path) => shown(repo, EDIT_BRANCH, path).toString('utf8');

function assertProtected(repo, paths) {
  for (const path of paths) assert.equal(sectionOf(onEdit(repo, path), SECTION).trim(), SAID, path);
}

test('TC-secret-files-06 (a) an edit gives a team of an earlier creator the section and the rules, and lists no edited file', () => {
  const repo = unprotectedTeam();

  const body = editedBody(repo);

  assertProtected(repo, AGENTS);
  assert.deepEqual(JSON.parse(onEdit(repo, SETTINGS)).permissions.deny.slice(-2), RULES);
  assert.equal(sectionText(body, EDITED), '');
});

test('TC-secret-files-06 (b) an edit keeps the agent and the settings the project changed and shows what it left out of them', () => {
  const repo = unprotectedTeam();
  const settings = JSON.parse(readFileSync(join(repo, SETTINGS), 'utf8'));
  settings.permissions.allow.push('Bash(make lint)');
  writeFileSync(join(repo, SETTINGS), asSettings(settings));
  writeFileSync(join(repo, CORE), `${readFileSync(join(repo, CORE), 'utf8')}\nA line the project added.\n`);
  git(['commit', '-q', '-am', 'Allow the linter and tell core one more thing'], repo);

  const body = editedBody(repo);

  for (const path of [CORE, SETTINGS]) assert.deepEqual(shown(repo, EDIT_BRANCH, path), shown(repo, 'main', path), path);
  assertProtected(repo, AGENTS.filter((path) => path !== CORE));
  assert.deepEqual(bulletsUnder(body, EDITED).sort(), [CORE, SETTINGS].sort());
  const lines = sectionText(body, EDITED).split('\n');
  assert.ok(lines.find((line) => line.startsWith(`- \`${CORE}\``)).includes(`The section "${SECTION}" was not applied.`), body);
  assert.ok(lines.includes(`+      "${RULES[0]}",`), body);
});
