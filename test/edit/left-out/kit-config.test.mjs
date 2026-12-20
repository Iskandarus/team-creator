import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { configKit, configSpec } from '../../build/config-file/support.mjs';
import { commitFiles, mergedTeam } from '../../build/described-kit/support.mjs';
import { removeTempFolders } from '../../support.mjs';
import { CARRY, EDITED, FIRST_LINE, TODAYS, listedUnder, mergedEdit, nothingProposed, onDescribedKit } from './support.mjs';

after(removeTempFolders);

const FILE = 'loop/loop.toml';
const FIRST = 'name = "my project"\n';
const GROWN = `${FIRST}\n[limits]\nminutes = 30\n`;
const fileFrom = (from) => ({ path: FILE, from, values: [{ key: 'tracker.board', answer: 'board.number' }] });

test('TC-edit-says-unapplied-06 a kept configuration of the kit is named for a table no field of the profile maps, and not when it holds what the creator would write', () => {
  const kit = configKit({ 'templates/config.toml': FIRST, 'templates/grown.toml': GROWN });
  const { repo } = mergedTeam(configSpec(kit, fileFrom('templates/config.toml')));
  commitFiles(repo, { [FILE]: 'name = "x"\n' }, 'Name the loop x');
  const spec = configSpec(kit, fileFrom('templates/grown.toml'));
  mergedEdit(repo, spec, onDescribedKit);

  const { message } = nothingProposed(repo, spec, onDescribedKit);

  assert.ok(message.startsWith(`${FIRST_LINE}\n`), message);
  assert.deepEqual(listedUnder(message, EDITED).map((line) => /^- `([^`]+)`/.exec(line)?.[1]), [FILE], message);
  const lines = message.split('\n');
  for (const line of [`--- ${FILE} (as the project has it)`, '+[limits]']) assert.ok(lines.includes(line), message);
  assert.ok(message.endsWith(`\n${CARRY}`), message);

  commitFiles(repo, { [FILE]: GROWN }, 'Take the limits of the loop over');

  assert.equal(nothingProposed(repo, spec, onDescribedKit).message, TODAYS);
});
