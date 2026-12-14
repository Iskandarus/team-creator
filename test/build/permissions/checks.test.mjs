import { VARIANTS } from '../kit-profile/support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allowWith, permissionsFor } from './support.mjs';

const TOOLS = ['gofmt -l *', 'go vet *', 'go test *'];

const WITH_CODE = [
  ['bash', '-c', 'go vet ./... && go test ./...'],
  ['bash', '-lc', 'make'],
  ['bash', '-eu', '-c', 'make'],
  ['sh', '-c', 'make'],
  ['zsh', '-c', 'make'],
  ['node', '-e', '1'],
  ['node', '-p', '1'],
  ['node', '--eval=1'],
  ['node', '--input-type=module', '-e', '1'],
  ['node', '--test', '-e', '1'],
  ['C:/tools/node.exe', '-e', '1'],
  ['python', '-c', '1'],
  ['python3.12', '-c', '1'],
  ['py', '-3', '-c', '1'],
  ['deno', 'eval', '1'],
  ['bun', '-e', '1'],
  ['ruby', '-e', '1'],
  ['perl', '-ne', 'print'],
  ['php', '-r', '1'],
  ['pwsh', '-Command', 'ls'],
  ['powershell', '-NoProfile', '-c', 'ls'],
  ['cmd', '/c', 'make'],
  ['npx', '-c', 'eslint'],
  ['npx', 'node', '-e', '1'],
  ['env', 'CI=1', 'bash', '-c', 'make'],
  ['git', '-c', 'core.pager=x', 'diff'],
  ['python', '-m', 'timeit', '1'],
  ['uv', 'run', 'python', '-c', '1'],
  ['npx', 'concurrently', 'bash -c make'],
  ['bash'],
  ['bash', '-s'],
  ['node', '-'],
  ['bash', 'npx', '-y', 'pkg'],
];

const ONE_ENTRY = [
  [['python', '-m', 'pytest', '-q'], 'python -m pytest *'],
  [['npx', 'eslint', 'src/**/*.ts'], 'npx eslint *'],
  [['dart', 'run', 'build_runner', 'build'], 'dart run build_runner *'],
  [['go', 'run', './cmd/check'], 'go run ./cmd/check *'],
  [['uv', 'run', 'pytest'], 'uv run pytest *'],
  [['npm', 'exec', '--', 'eslint', '.'], 'npm exec -- eslint .'],
  [['uv', 'run', 'python', 'tools/check.py'], 'uv run python tools/check.py'],
  [['npx', 'tsx', 'scripts/check.ts'], 'npx tsx scripts/check.ts'],
  [['pwsh', '-NoProfile', '-File', 'scripts/check.ps1'], 'pwsh -NoProfile -File scripts/check.ps1'],
  [['powershell', 'scripts/check.ps1'], 'powershell scripts/check.ps1'],
  [['env', 'CI=1', 'npm', 'test'], 'env CI=1 npm test'],
  [['php', 'artisan', 'test'], 'php artisan test'],
  [['npm', '--prefix', 'app', 'test'], 'npm --prefix app test'],
  [['bash', 'scripts/check.sh', 'form'], 'bash scripts/check.sh *'],
  [['node', 'scripts/check.mjs', '-e', 'prod'], 'node scripts/check.mjs *'],
  [['python', 'tools/check.py'], 'python tools/check.py *'],
  [['deno', 'test', '-A'], 'deno test *'],
  [['make'], 'make *'],
];

const BY_ANOTHER_NAME = [
  ['A=1', 'bash', 'x.sh'],
  ['NODE_ENV=test', 'node', 'x.mjs'],
  ['CI=1', 'npm', 'test'],
  ['nodejs', '-e', '1'],
  ['pypy3', '-c', '1'],
  ['python', '-m', 'cProfile', 'x.py'],
  ['hatch', 'run', 'python', '-c', '1'],
  ['mise', 'exec', '--', 'bash', '-c', 'make'],
  ['make', '--eval=all:'],
];

const HONEST = [
  [['hatch', 'run', 'pytest'], 'hatch run pytest *'],
  [['composer', 'exec', 'phpunit'], 'composer exec phpunit *'],
  [['pypy3', '-m', 'pytest'], 'pypy3 -m pytest *'],
  [['yarn', 'workspace', 'app', 'test'], 'yarn workspace app test'],
  [['devbox', 'run', 'lint'], 'devbox run lint'],
  [['tox', '-e', 'lint'], 'tox -e lint'],
  [['pytest', '-c', 'ci.ini'], 'pytest -c ci.ini'],
];

const ASKED_TOO = [
  ['uv', 'run', '-'],
  ['deno', 'run', '-'],
  ['bash', '/dev/stdin'],
  ['uv', 'run', '/dev/stdin'],
  ['pwsh', '-File', '-'],
  ['pwsh', '-enc', 'bHM=', '-File', 'scripts/check.ps1'],
  ['npx'],
  ['npm', 'exec', '--'],
  ['sudo', '-s'],
  ['xargs', 'git'],
  ['env', 'xargs', 'make'],
  ['bash', 'my checks/all.sh'],
  ['bash', '$CHECKS/all.sh'],
  ['bash', 'scripts/*.sh'],
  ['node -e'],
  ['npx', 'node@20', '-p', '1'],
  ['npx', 'node@lts/iron', '-p', '1'],
  ['uvx', 'python@3.12', '-c', '1'],
  ['uv', 'run', '--with', 'go', 'python', '-c', '1'],
  ['npm', '--prefix', 'app', 'exec', '--', 'bash'],
  ['yarn', 'node', '-e', '1'],
  ['npx', 'deno', 'eval', '1'],
  ['make', '--eval=all:'],
  ['PATH+=:tools', 'npm', 'test'],
  ['bun'],
  ['deno', '-A', 'scripts/check.ts'],
  ...['bash', 'busybox', 'csh', 'julia', 'nodejs', 'pypy3', 'pythonw', 'tcsh'].map((name) => ['uv', 'run', name, '-p', '1']),
  ...['asyncio', 'code', 'cProfile', 'IPython', 'pdb', 'profile', 'runpy', 'timeit', 'trace'].map((name) => ['python3', '-m', name, 'x.py']),
  ['pythonw', '-m', 'code'],
  ['yarn', 'workspace', 'app', 'exec', 'bash'],
];

const EXACT_TOO = [
  ['yarn'],
  ['yarn', 'node', 'scripts/check.mjs'],
  ['npx', 'pnpm', 'test'],
  ['npx', 'deno', 'test'],
  ['npx', '-y', 'eslint', '.'],
  ['pdm', '-p', 'app', 'test'],
  ['cargo', '+nightly', 'test'],
  ['cargo', 'run'],
  ['uv', 'run', 'python', 'tools/check.py', 'node'],
  ['powershell', '-ExecutionPolicy', 'Bypass', '-File', 'scripts/check.ps1'],
  ['conda', 'run', '-n', 'app', 'pytest'],
  ['mise', 'x', '--', 'make', 'lint'],
  ['direnv', 'exec', '.', 'make'],
  ['corepack', 'pnpm', 'test'],
  ['stdbuf', '-oL', 'make'],
  ['pixi', '--quiet', 'run', 'lint'],
];

const AFTER_ITS_TOOL = [
  ['rye', 'run', 'pytest'],
  ['pixi', 'run', 'lint'],
  ['pythonw', '-m', 'pytest'],
];

const allowOn = (...runs) => permissionsFor({ ...VARIANTS.bot, checks: { ...VARIANTS.bot.checks, always: runs.map((run) => ({ run })) } }).allow;

for (const run of WITH_CODE) {
  test(`TC-settings-gaps-04 a check that holds code or reads it from its input is not allowed: ${JSON.stringify(run)}`, () => {
    assert.deepEqual(allowOn(run), allowWith(TOOLS));
    assert.deepEqual(allowOn(run), permissionsFor(VARIANTS.bot).allow);
  });
}

for (const [run, pattern] of ONE_ENTRY) {
  test(`TC-settings-gaps-05 a check is allowed after the script or the tool it names, or as its exact line: ${JSON.stringify(run)}`, () => {
    assert.deepEqual(allowOn(run), allowWith([pattern, ...TOOLS]));
  });
}

for (const run of BY_ANOTHER_NAME) {
  test(`TC-settings-gaps-07 a check that starts with an assignment or reaches an interpreter by another name is not allowed: ${JSON.stringify(run)}`, () => {
    assert.deepEqual(allowOn(run), allowWith(TOOLS));
    assert.deepEqual(allowOn(run), permissionsFor(VARIANTS.bot).allow);
  });
}

for (const [run, pattern] of HONEST) {
  test(`TC-settings-gaps-07 an honest check of a tool gets its one entry: ${JSON.stringify(run)}`, () => {
    assert.deepEqual(allowOn(run), allowWith([pattern, ...TOOLS]));
  });
}

test('a check that takes its code or its command from a pipe, a variable or a program of another name is not allowed', () => {
  for (const run of ASKED_TOO) assert.deepEqual(allowOn(run), allowWith(TOOLS), JSON.stringify(run));
});

test('a program that can start others is allowed as its exact line when it names no tool of its own', () => {
  for (const run of EXACT_TOO) assert.deepEqual(allowOn(run), allowWith([run.join(' '), ...TOOLS]), JSON.stringify(run));
});

test('a runner that names a tool is allowed after that tool', () => {
  for (const run of AFTER_ITS_TOOL) assert.deepEqual(allowOn([...run, '-q']), allowWith([`${run.join(' ')} *`, ...TOOLS]), JSON.stringify(run));
});
