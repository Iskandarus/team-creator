import assert from 'node:assert/strict';
import { test } from 'node:test';
import { denying, matches, partsOf } from './matcher.mjs';

const MATCHED = [
  ['Bash(git push *)', 'git push'],
  ['Bash(git push *)', 'git push origin main'],
  ['Bash(git push:*)', 'git push origin main'],
  ['Bash(git push *:main)', 'git push origin HEAD:main'],
  ['Bash(git push* -f*)', 'git push origin core/x -f'],
  ['Bash(npm run build)', 'npm run build'],
  ['Bash(ls*)', 'lsof'],
  ['Bash(* --help *)', 'npm --help x'],
  ['Bash(git log * main)', 'git log --oneline main'],
];

const NOT_MATCHED = [
  ['Bash(git push *--force)', 'git push --force-with-lease origin core/x'],
  ['Bash(git push * main)', 'git push main'],
  ['Bash(git push * main *)', 'git push origin main'],
  ['Bash(git push *)', 'git pushed'],
  ['Bash(git push *)', 'cd ../wt && git push'],
  ['Bash(npm run build)', 'npm run build --watch'],
  ['Bash(* --help *)', 'npm --help'],
  ['Bash(a.c)', 'abc'],
];

const PARTS = [
  ['cd ../wt && git push --force', ['cd ../wt', 'git push --force']],
  ['a; b | c || d & e |& f\ng', ['a', 'b', 'c', 'd', 'e', 'f', 'g']],
  ['git commit -m "a && b; c"', ['git commit -m "a && b; c"']],
  ['echo "$(git push -f)"', ['echo "$(git push -f)"', 'git push -f']],
  ['(cd x; git push -f)', ['(cd x; git push -f)', 'cd x', 'git push -f']],
  ['git push origin HEAD:main 2>&1', ['git push origin HEAD:main 2>&1']],
];

const DENIED = ['git push -f', 'FOO=bar git push -f', 'timeout 30 git push -f', 'A="b c" nohup git push -f', 'command git push -f', 'for x in a b; do git push -f; done', 'echo $(git push -f)'];
const NOT_DENIED = ['npx git push -f', 'bash -c "git push -f"', 'echo "git push -f"', 'command -v git push -f'];

test('the matcher reads a rule as the documentation of the permissions does', () => {
  for (const [entry, command] of MATCHED) assert.equal(matches(entry, command), true, `${entry} ${command}`);
  for (const [entry, command] of NOT_MATCHED) assert.equal(matches(entry, command), false, `${entry} ${command}`);
});

test('the matcher splits a line at the separators the documentation names and looks into what is nested', () => {
  for (const [line, parts] of PARTS) assert.deepEqual(partsOf(line), parts, line);
});

test('the matcher looks past a wrapper, an assignment and a loop, and not past a runner or a quote', () => {
  const entries = ['Bash(git push -f*)'];

  for (const line of DENIED) assert.deepEqual(denying(entries, line), entries, line);
  for (const line of NOT_DENIED) assert.deepEqual(denying(entries, line), [], line);
});
