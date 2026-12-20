import { pathOf } from './support.mjs';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { EDIT_BRANCH, buildAndPropose, bulletsUnder, commitRecordHash, editSpec, git, mergedProject, sectionText, shown, specOf } from '../../edit/support.mjs';
import { agentsIn, removeTempFolders } from '../../support.mjs';

after(removeTempFolders);

const EDITED = 'Files the project edited, kept as they are';
const LIMITS = ['maxTurns: 150', 'disallowedTools: Agent'];

/** A merged team of `spec` whose files of `names` and their hashes in the record are those of a creator that wrote them as `earlier` gives them. */
function teamWith(spec, names, earlier) {
  const { repo } = mergedProject(spec);
  const texts = names(repo).map((name) => {
    const path = pathOf(name);
    const written = readFileSync(join(repo, path), 'utf8');
    const text = earlier(written);
    assert.notEqual(text, written, `${name} as an earlier creator wrote it`);
    writeFileSync(join(repo, path), text);
    return [path, text];
  });
  for (const [path, text] of texts) commitRecordHash(repo, path, text);
  return repo;
}

function edit(repo, spec) {
  const { built, proposed, pulls } = buildAndPropose(repo, spec);
  assert.equal(built.status, 0, built.stderr);
  assert.equal(proposed.status, 0, proposed.stderr);
  return pulls()[0].body;
}

const onBranch = (repo, path) => shown(repo, EDIT_BRANCH, path).toString('utf8');

const withoutLimits = (text) => text.replace(/^maxTurns: \d+\ndisallowedTools: Agent\n/m, '');
const teamWithoutLimits = () => teamWith(specOf('go-cli'), agentsIn, withoutLimits);

test('TC-agent-limits-05 (a) an edit writes both lines into an agent file nobody changed', () => {
  const repo = teamWithoutLimits();

  const body = edit(repo, editSpec());

  const lines = onBranch(repo, pathOf('core')).split('\n');
  for (const line of LIMITS) assert.equal(lines.filter((text) => text === line).length, 1, line);
  assert.equal(bulletsUnder(body, EDITED), null);
});

test('TC-agent-limits-05 (b) an edit keeps an agent file the project changed and names the front matter it did not get', () => {
  const repo = teamWithoutLimits();
  const path = pathOf('core');
  const changed = readFileSync(join(repo, path), 'utf8').replace('model: sonnet', 'model: opus');
  writeFileSync(join(repo, path), changed);
  git(['commit', '-q', '-am', 'Run core on opus'], repo);

  const body = edit(repo, editSpec());

  assert.equal(onBranch(repo, path), changed);
  assert.ok(changed.includes('model: opus'));
  assert.deepEqual(bulletsUnder(body, EDITED), [path]);
  assert.ok(sectionText(body, EDITED).includes('The changes to the opening of the file were not applied.'), body);
  for (const line of LIMITS) assert.ok(body.split('\n').some((text) => text.trim() === `+${line}`), line);
});
