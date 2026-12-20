import { buildAndPropose, git, mergedProject, commitRecordHash, specOf } from '../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { buildOn, mergedTeam, proposeOn, specOn } from '../../build/described-kit/support.mjs';
import { loopKit } from '../../setup/kit-profile/support.mjs';
import { removeTempFolders } from '../../support.mjs';
import { CARRY, EDITED, FIRST_LINE, OTHER_BYTES, TODAYS, commitText, listedUnder, mergeEdit, nothingProposed } from './support.mjs';

after(removeTempFolders);

const REMOVED = 'Files the project removed, not added again';
const STATE = "State folders of the kit the project's `.gitignore` does not name";
const RELAY = 'docs/workflow/autopilot/relay.md';
const DOCS_AGENT = '.claude/agents/docs.md';
const SETTINGS = '.claude/settings.json';

const textOf = (repo, path) => readFileSync(join(repo, path), 'utf8');

function leftOut(repo, spec, steps) {
  const { message } = nothingProposed(repo, spec, steps);
  assert.ok(message.startsWith(`${FIRST_LINE}\n`), message);
  assert.ok(!message.includes(TODAYS), message);
  return message;
}

function mergedEdit(repo, spec, steps = buildAndPropose) {
  const { built, proposed } = steps(repo, spec);
  assert.deepEqual([built.status, proposed.status], [0, 0], `${built.stderr}${proposed.stderr}`);
  mergeEdit(repo);
}

test('TC-edit-says-unapplied-04 (a) a file the project removed is named, with nothing to carry over', () => {
  const { repo } = mergedProject(specOf('go-cli'));
  git(['rm', '-q', RELAY], repo);
  git(['commit', '-q', '-m', 'Run without the relay'], repo);

  const message = leftOut(repo, specOf('go-cli'));

  assert.deepEqual(listedUnder(message, REMOVED), [`- \`${RELAY}\``]);
  assert.ok(!message.includes('carries over by hand'), message);
});

test('TC-edit-says-unapplied-04 (b) the kept agent of a role an earlier edit dropped is named', () => {
  const { repo } = mergedProject(specOf('go-cli'));
  commitText(repo, DOCS_AGENT, `${textOf(repo, DOCS_AGENT)}\nA line the project added.\n`, 'Tell the docs writer one more thing');
  const { docs, ...roles } = specOf('go-cli').roles;
  const spec = { ...specOf('go-cli'), roles };
  mergedEdit(repo, spec);

  const message = leftOut(repo, spec);

  assert.deepEqual(listedUnder(message, EDITED).filter((line) => line.startsWith('- ')), [`- \`${DOCS_AGENT}\` (${OTHER_BYTES}): the new spec no longer has it; the creator would remove it.`]);
});

test('TC-edit-says-unapplied-04 (c) a state folder of the kit .gitignore does not name is named', () => {
  const kit = loopKit();
  const { repo } = mergedTeam(specOn(kit));
  const spec = specOn(kit, { state: ['.loop/', 'var/kit/'] });
  const steps = (root, given) => {
    const built = buildOn(root, given);
    const proposed = proposeOn(root);
    return { built, proposed, pulls: () => proposed.pulls, calls: () => [] };
  };
  mergedEdit(repo, spec, steps);

  const message = leftOut(repo, spec, steps);

  assert.deepEqual(listedUnder(message, STATE), ['- `var/kit/`: the kit keeps the state of its runs there, and an edit writes no `.gitignore`; the owner adds this line to it.']);
  assert.ok(!message.includes('carries over by hand'), message);
});

test("TC-edit-says-unapplied-04 (d) the creator's version of kept settings is shown", () => {
  const { repo } = mergedProject(specOf('go-cli'));
  commitRecordHash(repo, SETTINGS, 'another text');
  commitText(repo, SETTINGS, `${JSON.stringify({ ...JSON.parse(textOf(repo, SETTINGS)), env: { CSVTIDY_LOG: 'quiet' } }, null, 2)}\n`, 'Log less');

  const message = leftOut(repo, specOf('go-cli'));

  assert.deepEqual(listedUnder(message, EDITED), [`- \`${SETTINGS}\` (${OTHER_BYTES}).`]);
  assert.ok(message.split('\n').includes(`--- ${SETTINGS} (as the project has it)`), message);
  assert.ok(message.endsWith(`\n${CARRY}`), message);
});
