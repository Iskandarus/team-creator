import { CLONE, specOf } from '../../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { rightsOf } from '../../../build/render/rights/model.mjs';
import { teamFiles } from '../../../build/render/files.mjs';
import { validSpec } from '../../../build/spec/validate.mjs';
import { SPECS } from '../kit-profile/default-team.mjs';
import { RAW_VARIANTS } from '../kit-profile/support.mjs';
import { READING, probed, secretSpec, withTools } from './support.mjs';

const CHECKS = ['gofmt -l .', 'go vet ./...', 'go test ./...'];
const FIXED = { reach: 'any', merge: 'never', 'push-main': 'never', 'force-push': 'never' };
const writes = (...folders) => folders.map((folder) => ({ folder, except: [] }));

const rightsIn = (raw) => Object.fromEntries(probed(raw).map(({ name, rights }) => [name, rights]));

test('TC-role-rights-01 the rights of go-cli are worked out for its five agents', () => {
  assert.deepEqual(rightsIn(specOf('go-cli')), {
    core: { write: writes('cmd/', 'internal/'), change: true, run: CHECKS, ...FIXED },
    docs: { write: writes('docs/'), change: true, run: [], ...FIXED },
    'test-designer': { write: [], change: false, run: [], ...FIXED },
    reviewer: { write: [], change: false, run: CHECKS, ...FIXED },
    fixer: { write: writes('cmd/', 'internal/', 'docs/'), change: true, run: CHECKS, ...FIXED },
  });
});

test('TC-role-rights-01 in the worked example a folder of another role is taken out, the testers run any command and every agent has the secret file', () => {
  const rights = rightsIn(specOf('worked-example'));

  assert.deepEqual(rights.docs.write, [{ folder: 'docs/', except: ['docs/design/'] }]);
  for (const tester of ['qa-desktop', 'qa-mobile']) assert.deepEqual([rights[tester].write, rights[tester].change, rights[tester].run], [[], false, 'any'], tester);
  assert.equal(Object.keys(rights).length, 10);
  for (const [name, { 'read-secret': secret }] of Object.entries(rights)) assert.deepEqual(secret, { value: 'never', files: ['app/dart_defines.json'] }, name);
});

test('an author runs the checks of its folders and the dependencies of its files, and an agent without Bash runs none', () => {
  const spec = { ...specOf('go-cli'), dependencies: [{ folder: '.', files: ['cmd/go.sum'], run: ['go', 'mod', 'download'] }] };

  const rights = rightsIn(spec);
  const reading = rightsIn(withTools(spec, { core: READING }));

  assert.deepEqual([rights.core.run, rights.docs.run, rights.reviewer.run], [[...CHECKS, 'go mod download'], [], [...CHECKS, 'go mod download']]);
  assert.deepEqual([reading.core.write, reading.core.change, reading.core.run], [[], false, []]);
});

const loose = { ...specOf('go-cli'), roles: { ...specOf('go-cli').roles, notes: { ...specOf('go-cli').roles.docs, folders: ['docs/notes'] }, docs: { ...specOf('go-cli').roles.docs, folders: ['docs'] } } };
const BOTH_FORMS = [...SPECS.map((path) => [path, JSON.parse(readFileSync(join(CLONE, path), 'utf8'))]), ['a full spec with a secret', secretSpec({ docs: READING })], ['folders without their slash', loose]];

for (const [label, raw] of BOTH_FORMS) {
  test(`the rights worked out from the owner's answers are those of the spec as it is read: ${label}`, () => {
    for (const testers of [true, false]) {
      const kit = { has: { testers } };

      assert.deepEqual(rightsOf(raw, kit), rightsOf(validSpec(raw), kit));
    }
  });
}

test('the tools of the agents every team has are those of their files', () => {
  const files = teamFiles(validSpec(RAW_VARIANTS.bot));

  for (const { name, tools } of probed(RAW_VARIANTS.bot)) assert.equal(/^tools: (.*)$/m.exec(files.get(`.claude/agents/${name}.md`))[1], tools.join(', '), name);
});
