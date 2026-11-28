import { bytesAt, projectWithOrigin, proposeOnBranchOf, removeTempFolders, specOf } from './support.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { configOf } from '../../build/render/config.mjs';
import { validSpec } from '../../build/spec/validate.mjs';

after(removeTempFolders);

const BRANCH = 'creator/form-case';
const CONFIG = 'autopilot.config.json';

const builtRaw = () => structuredClone(configOf(validSpec(specOf('go-cli'))).raw);

const EXAMPLES = [
  { label: 'form.maxFileLines 0', config: () => ({ ...builtRaw(), form: { ...builtRaw().form, maxFileLines: 0 } }), line: 'autopilot.config.json: form.maxFileLines must be a whole number above 0.' },
  { label: 'no form key', config: () => { const { form, ...rest } = builtRaw(); return rest; }, line: 'autopilot.config.json: form is missing.' },
  { label: 'no configuration at all', config: () => null, line: 'autopilot.config.json: the file is missing at the root of the project.' },
];

describe('TC-form-check-without-board-04 a form check that did not run says so with its own line', () => {
  for (const { label, config, line } of EXAMPLES) {
    test(`TC-form-check-without-board-04 ${label}`, () => {
      const { repo } = projectWithOrigin();
      const raw = config();
      assert.equal(raw?.project?.number, undefined);
      const text = raw === null ? null : `${JSON.stringify(raw, null, 2)}\n`;
      if (text !== null) writeFileSync(join(repo, CONFIG), text);
      mkdirSync(join(repo, 'notes'));
      writeFileSync(join(repo, 'notes', 'plan.md'), '# Plan\n\nTidy the CSV files.\n');
      const paths = [...(text === null ? [] : [CONFIG]), 'notes/plan.md'];

      const { result } = proposeOnBranchOf(repo, { branch: BRANCH, paths });

      assert.ok(result.form.includes('did not run'), result.form);
      assert.ok(result.form.includes(line), result.form);
      assert.ok(!result.form.includes('FAILED'), result.form);
      assert.ok(!result.form.includes('in files the project already had'), result.form);
      if (text === null) assert.throws(() => bytesAt(join(repo, '.git'), BRANCH, CONFIG));
      else assert.equal(bytesAt(join(repo, '.git'), BRANCH, CONFIG).toString('utf8'), text);
    });
  }
});
