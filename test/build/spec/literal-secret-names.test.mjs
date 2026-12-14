import { emptyRepo, git, removeTempFolders } from '../../support.mjs';
import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { missingWorktreeInputs } from '../../../build/spec/project/worktree-inputs.mjs';

after(removeTempFolders);

const SECRET = 'config/[dev].env';

function commit(repo, files, forced = []) {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), text);
  }
  git(['add', '-A'], repo);
  for (const path of forced) git(['add', '-f', path], repo);
  git(['commit', '-q', '-m', 'Start the project'], repo);
}

function projectWithBracketSecret() {
  const repo = emptyRepo();
  commit(repo, { '.gitignore': 'config/\\[dev\\].env\n', 'config/d.env': 'a\n', 'config/[dev].env.example': 'b\n' });
  return repo;
}

test('TC-worktree-secret-names-01 a secret file with glob characters is listed beside a tracked file its name matches as a pattern', () => {
  const repo = projectWithBracketSecret();
  assert.deepEqual(missingWorktreeInputs(repo, [], [SECRET]), [SECRET]);
  assert.deepEqual(missingWorktreeInputs(repo, [SECRET], [SECRET]), []);
});

test('TC-worktree-secret-names-02 a secret file is judged by the rules that match its name, not by the rule of another file', () => {
  const repo = emptyRepo();
  commit(repo, { '.gitignore': 'd.env\n', 'config/d.env': 'a\n', 'config/[dev].env.example': 'b\n' }, ['config/d.env']);
  assert.deepEqual(missingWorktreeInputs(repo, [], [SECRET]), []);
});

test('TC-worktree-secret-names-03 a failed git check-ignore call is an error, not a file that is not ignored', (t) => {
  const repo = projectWithBracketSecret();
  const real = childProcess.spawnSync;
  t.after(() => {
    childProcess.spawnSync = real;
    syncBuiltinESMExports();
  });
  childProcess.spawnSync = (command, args, options) => {
    if (command === 'git' && args[0] === 'check-ignore' && String(options?.input ?? '').includes(SECRET)) {
      return { status: 128, stdout: '', stderr: 'fatal: the test failed this git call\n' };
    }
    return real(command, args, options);
  };
  syncBuiltinESMExports();
  assert.throws(() => missingWorktreeInputs(repo, [], [SECRET]), (error) => error instanceof Error && error.message.startsWith('git check-ignore failed: fatal: the test failed this git call'));
});
