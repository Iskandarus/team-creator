import { editLines, proposalLines, under } from '../kit-profile/proposal/support.mjs';
import { RAW_VARIANTS } from '../kit-profile/support.mjs';
import { otherKit } from '../kit-profile/own-words/support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validSpec } from '../../../build/spec/validate.mjs';
import { permissionsFor } from './support.mjs';

const SECTION = '### The checks the settings do not allow';
const ADVICE = '- A check put into a script file of the project, as `bash scripts/check.sh`, is allowed once the spec names that file.';
const asked = (text) => `- The settings do not allow \`${text}\` by themselves: an agent asks before it runs it.`;
const SHIPPED = {};
const OTHER = { profile: otherKit() };
const KITS = [[SHIPPED, '### The roles'], [OTHER, '### The kit']];
const DESCRIPTIONS = [proposalLines, editLines];

const base = RAW_VARIANTS.bot;
const withChecks = ({ always = [], area = [], dependencies, spec = base } = {}) => ({
  ...spec,
  checks: { ...spec.checks, always, areas: [{ ...spec.checks.areas[0], checks: [...spec.checks.areas[0].checks, ...area.map((run) => ({ run }))] }] },
  ...(dependencies === undefined ? {} : { dependencies }),
});
const always = (...runs) => withChecks({ always: runs.map((run) => ({ run })) });

const headings = (lines) => lines.filter((line) => line.startsWith('#'));
const without = (lines) => {
  const at = lines.indexOf(SECTION);
  return [...lines.slice(0, at - 1), ...lines.slice(at + 2 + under(lines, SECTION).length)];
};

test('TC-checks-not-allowed-01 a check that holds code is named once, with the advice, right after its place', () => {
  const spec = always(['bash', '-c', 'go vet ./... && go test ./...']);
  for (const linesOf of DESCRIPTIONS) {
    for (const [kit, before] of KITS) {
      const lines = linesOf({ spec, ...kit });
      const plain = linesOf({ spec: base, ...kit });

      assert.deepEqual(under(lines, SECTION), [asked('bash -c "go vet ./... && go test ./..."'), ADVICE]);
      const names = headings(lines);
      assert.equal(names[names.indexOf(SECTION) - 1], before);
      assert.equal(plain.includes(SECTION), false);
      assert.deepEqual(without(lines), plain);
    }
  }
});

test('TC-checks-not-allowed-02 each check is named once in the order of the settings, with the advice once', () => {
  const spec = withChecks({ always: [{ run: ['bash', '-c', 'make lint'] }, { run: ['node', '--test'] }], area: [['bash', '-c', 'make lint'], ['CI=1', 'npm', 'test']], dependencies: [{ folder: '.', files: ['go.sum'], run: ['bash', '-lc', 'go mod download'] }] });
  for (const linesOf of DESCRIPTIONS) {
    for (const [kit] of KITS) assert.deepEqual(under(linesOf({ spec, ...kit }), SECTION), [asked('bash -c "make lint"'), asked('CI=1 npm test'), asked('bash -lc "go mod download"'), ADVICE]);
  }
});

test('TC-checks-not-allowed-03 a spec whose checks are all allowed keeps every byte of its description', () => {
  const allowed = always(['npm', 'exec', '--', 'eslint', '.'], ['pwsh', '-NoProfile', '-File', 'scripts/check.ps1'], ['bash', 'scripts/check.sh', 'form']);
  const { checks, ...noChecks } = base;
  for (const linesOf of DESCRIPTIONS) {
    for (const [kit] of KITS) {
      const plain = linesOf({ spec: base, ...kit }).join('\n');

      assert.equal(linesOf({ spec: allowed, ...kit }).join('\n'), plain);
      assert.equal(linesOf({ spec: noChecks, ...kit }).join('\n'), plain);
      assert.equal(linesOf({ spec: undefined, ...kit }).includes(SECTION), false);
    }
  }
});

const SAFE_CASES = [
  [['bash', '-c', 'echo `date`'], '``bash -c "echo `date`"``'],
  [['bash', '-c', 'echo ``x``'], '```bash -c "echo ``x``"```'],
  [['bash', '-c', 'go vet ./...\n\n## Next\n\n- Merged'], '`bash -c "go vet ./...\\n\\n## Next\\n\\n- Merged"`'],
  [['bash', '-c', 'go vet ./...\r\n\r\n## Next\r\n\r\n- Merged'], '`bash -c "go vet ./...\\n\\n## Next\\n\\n- Merged"`'],
  [['bash', '-c', 'a\rb'], '`bash -c "a\\nb"`'],
];

for (const [run, span] of SAFE_CASES) {
  test(`TC-checks-not-allowed-04 a check that would break the Markdown stands on one line in code marks: ${JSON.stringify(run)}`, () => {
    for (const linesOf of DESCRIPTIONS) {
      for (const [kit] of KITS) {
        const lines = linesOf({ spec: always(run), ...kit });

        assert.deepEqual(under(lines, SECTION), [`- The settings do not allow ${span} by themselves: an agent asks before it runs it.`, ADVICE]);
        assert.deepEqual(headings(lines), headings(linesOf({ spec: always(['bash', '-c', 'make']), ...kit })));
      }
    }
  });
}

const LEFT_OUT = [
  ['bash', '-c', 'go vet ./... && go test ./...'], ['bash', '-lc', 'make'], ['bash', '-eu', '-c', 'make'], ['sh', '-c', 'make'], ['zsh', '-c', 'make'],
  ['node', '-e', '1'], ['node', '-p', '1'], ['node', '--eval=1'], ['node', '--input-type=module', '-e', '1'], ['node', '--test', '-e', '1'],
  ['C:/tools/node.exe', '-e', '1'], ['python', '-c', '1'], ['python3.12', '-c', '1'], ['py', '-3', '-c', '1'], ['deno', 'eval', '1'], ['bun', '-e', '1'],
  ['ruby', '-e', '1'], ['perl', '-ne', 'print'], ['php', '-r', '1'], ['pwsh', '-Command', 'ls'], ['powershell', '-NoProfile', '-c', 'ls'], ['cmd', '/c', 'make'],
  ['npx', '-c', 'eslint'], ['npx', 'node', '-e', '1'], ['env', 'CI=1', 'bash', '-c', 'make'], ['git', '-c', 'core.pager=x', 'diff'], ['python', '-m', 'timeit', '1'],
  ['uv', 'run', 'python', '-c', '1'], ['npx', 'concurrently', 'bash -c make'], ['bash'], ['bash', '-s'], ['node', '-'], ['bash', 'npx', '-y', 'pkg'],
  ['A=1', 'bash', 'x.sh'], ['NODE_ENV=test', 'node', 'x.mjs'], ['CI=1', 'npm', 'test'], ['nodejs', '-e', '1'], ['pypy3', '-c', '1'], ['python', '-m', 'cProfile', 'x.py'],
  ['hatch', 'run', 'python', '-c', '1'], ['mise', 'exec', '--', 'bash', '-c', 'make'], ['make', '--eval=all:'],
];
const KEPT = [
  ['python', '-m', 'pytest', '-q'], ['npx', 'eslint', 'src/**/*.ts'], ['dart', 'run', 'build_runner', 'build'], ['go', 'run', './cmd/check'], ['uv', 'run', 'pytest'],
  ['npm', 'exec', '--', 'eslint', '.'], ['uv', 'run', 'python', 'tools/check.py'], ['npx', 'tsx', 'scripts/check.ts'],
  ['pwsh', '-NoProfile', '-File', 'scripts/check.ps1'], ['powershell', 'scripts/check.ps1'], ['env', 'CI=1', 'npm', 'test'], ['php', 'artisan', 'test'],
  ['npm', '--prefix', 'app', 'test'], ['bash', 'scripts/check.sh', 'form'], ['node', 'scripts/check.mjs', '-e', 'prod'], ['python', 'tools/check.py'],
  ['deno', 'test', '-A'], ['make'], ['hatch', 'run', 'pytest'], ['composer', 'exec', 'phpunit'], ['pypy3', '-m', 'pytest'], ['yarn', 'workspace', 'app', 'test'],
  ['devbox', 'run', 'lint'], ['tox', '-e', 'lint'], ['pytest', '-c', 'ci.ini'],
];

for (const [group, named] of [[LEFT_OUT, true], [KEPT, false]]) {
  for (const run of group) {
    test(`TC-checks-not-allowed-05 a check is named exactly when the settings give it no entry (${named ? 'named' : 'not named'}): ${JSON.stringify(run)}`, () => {
      const spec = always(run);
      const before = permissionsFor(validSpec(base)).allow;
      const gained = permissionsFor(validSpec(spec)).allow.length > before.length;

      assert.equal(gained, !named);
      for (const linesOf of DESCRIPTIONS) assert.equal(linesOf({ spec }).includes(SECTION), named);
    });
  }
}
