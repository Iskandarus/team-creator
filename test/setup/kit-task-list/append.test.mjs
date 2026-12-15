import { removeTempFolders, tempFolder } from '../../support.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { appendTasks } from '../../../setup/task-list/append.mjs';

after(removeTempFolders);

const TASKS = [{ title: 'Read a CSV file' }, { title: 'Trim the cells' }, { title: 'Describe the options' }];

/** A project folder holding `files` (path to text). */
function projectWith(files) {
  const root = tempFolder('kit-task-list-append-');
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

const listIn = (root, path = 'tasks.md') => readFileSync(join(root, path), 'utf8');

test('a title whose line the task file holds already is not appended again, and the others keep the owner\'s order', () => {
  const root = projectWith({ 'tasks.md': '- [x] Trim the cells\n' });

  const appended = appendTasks(root, { path: 'tasks.md', entry: '- [x] {title}', tasks: TASKS });

  assert.equal(appended, 2);
  assert.equal(listIn(root), '- [x] Trim the cells\n- [x] Read a CSV file\n- [x] Describe the options\n');
  assert.equal(appendTasks(root, { path: 'tasks.md', entry: '- [x] {title}', tasks: TASKS }), 0);
  assert.equal(listIn(root), '- [x] Trim the cells\n- [x] Read a CSV file\n- [x] Describe the options\n');
});

test('a task file with Windows line ends gets its lines with the same ends, and every title of an entry is replaced', () => {
  const root = projectWith({ 'lists/tasks.md': '# Tasks\r\n\r\n- one' });

  appendTasks(root, { path: 'lists/tasks.md', entry: '- {title} ({title})', tasks: TASKS.slice(0, 1) });

  assert.equal(listIn(root, 'lists/tasks.md'), '# Tasks\r\n\r\n- one\r\n- Read a CSV file (Read a CSV file)\r\n');
});

test('an empty task file takes the lines as they are', () => {
  const root = projectWith({ 'tasks.md': '' });

  assert.equal(appendTasks(root, { path: 'tasks.md', entry: '{title}', tasks: TASKS.slice(1, 2) }), 1);
  assert.equal(listIn(root), 'Trim the cells\n');
});

/** Links `link` in `root` to `target` as `type`; answers the path to read through it, or none when this system makes no such link. */
function linked(root, link, target, type, through) {
  try {
    symlinkSync(target, join(root, link), type);
    return [through];
  } catch {
    return [];
  }
}

test('a task file that is not in the project, is a folder or is reached through a link is left alone', () => {
  const outside = projectWith({ 'tasks.md': '- one\n' });
  const root = projectWith({ 'lists/.keep': '' });
  const list = (path) => ({ path, entry: '- {title}', tasks: TASKS });
  const links = [...linked(root, 'linked.md', join(outside, 'tasks.md'), 'file', 'linked.md'), ...linked(root, 'through', outside, 'junction', 'through/tasks.md')];

  for (const path of ['tasks.md', 'lists', ...links]) assert.equal(appendTasks(root, list(path)), null, path);
  assert.equal(listIn(outside), '- one\n');
});
