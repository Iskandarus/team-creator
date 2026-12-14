import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CLONE } from '../../support.mjs';
import { firstTasks } from '../../../build/spec/first-tasks.mjs';
import { KINDS } from '../../../build/spec/regression.mjs';

const read = (path) => readFileSync(new URL(path, `file:///${CLONE.replace(/\\/g, '/')}`), 'utf8');

test('TC-regression-question-06 the guide spec table names every kind and the questions row decides regression', () => {
  const row = read('guide.md').split('\n').find((line) => line.startsWith('|') && line.includes('`regression`'));
  assert.ok(row, 'no regression row in the spec table of guide.md');
  for (const kind of KINDS) assert.ok(row.includes(`\`${kind}\``), `${kind} is not in ${row}`);

  const questions = read('references/questions.md');
  const client = questions.slice(questions.indexOf('## Client level'));
  const next = client.indexOf('\n## ', 4);
  const rows = (next === -1 ? client : client.slice(0, next)).split('\n').filter((line) => line.startsWith('|'));
  assert.ok(rows.some((line) => { const cells = line.split('|').slice(1, -1); return cells.length === 2 && cells[1].includes('`regression`'); }), 'no Client row decides regression');
});

const BANNED_AT_CLIENT_LEVEL = ['database', 'api', 'ci', 'migration', 'repository', 'framework', 'stack', 'deploy', 'lint', 'docker', 'node'];

test('TC-regression-question-06 the guide gives a catalogue task the build takes, and the Client question holds no banned word', () => {
  const row = read('guide.md').split('\n').find((line) => line.startsWith('| `regression`'));
  const [, title, type, goal] = row.match(/the title `([^`]+)`, type `([^`]+)`, and the goal `([^`]+)`/);
  assert.deepEqual(firstTasks([{ title, type, goal }]).map((task) => task.goal), [goal]);

  const ask = read('references/questions.md').split('\n').find((line) => line.endsWith('`regression` |')).split('|')[1];
  const words = ask.toLowerCase().match(/[a-z]+/g);
  assert.deepEqual(BANNED_AT_CLIENT_LEVEL.filter((word) => words.includes(word)), []);
});
