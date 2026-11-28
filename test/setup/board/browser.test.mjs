import { TEST_ON_LINE, boardStep, removeTempFolders, restoreEnvironment } from './support.mjs';
import { browserSpec } from '../../testers/support.mjs';
import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';

afterEach(restoreEnvironment);
after(removeTempFolders);

test('TC-browser-tester-06 the board of a team with a desktop and a browser tester gets qa-browser in Agent and the Browser option of Test on', () => {
  const { run, said, fields } = boardStep(browserSpec());

  const { board } = run();

  assert.equal(board.number, 7);
  const made = fields(7);
  assert.deepEqual(made.Agent, ['backend', 'frontend', 'shell', 'ops', 'docs', 'test-designer', 'fixer', 'qa-desktop', 'qa-browser']);
  assert.deepEqual(made['Test on'], ['Desktop', 'Mobile', 'Both', 'Browser']);
  assert.equal(said.filter((line) => TEST_ON_LINE.test(line)).length, 1, said.join('\n'));
});
