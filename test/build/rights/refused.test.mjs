import '../../support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { teamFiles } from '../../../build/render/files.mjs';
import { RIGHTS } from '../../../build/render/rights/model.mjs';
import { claudeCode } from '../../../build/render/targets/claude-code.mjs';
import { SpecError } from '../../../build/spec/fields.mjs';
import { validSpec } from '../../../build/spec/validate.mjs';
import { RAW_VARIANTS } from '../kit-profile/support.mjs';
import { VAULT_FILE, probed, secretSpec, vault } from './support.mjs';

const render = (raw, targets) => teamFiles(validSpec(raw), { targets });
const refusal = (named) => `The target vault does not enforce rights it must: ${named}. Nothing was written.`;

const REFUSED = [
  [{ merge: 'partly' }, 'merge (partly)'],
  [{ 'read-secret': 'stated' }, 'read-secret (stated)'],
  [{ merge: 'partly', 'read-secret': 'stated' }, 'merge (partly), read-secret (stated)'],
  [{ merge: undefined }, 'merge (none)'],
];

for (const [answers, named] of REFUSED) {
  test(`TC-role-rights-03 a right the target must enforce and does not stops the render: ${named}`, () => {
    let rendered = 0;
    const target = vault(answers);
    const counted = { ...target, files: (model) => { rendered += 1; return target.files(model); } };

    assert.throws(() => render(secretSpec(), [claudeCode, counted]), (error) => error instanceof SpecError && error.message === refusal(named));
    assert.equal(rendered, 0);
  });
}

const RENDERED = [
  ['a right it need not enforce', secretSpec(), [claudeCode, vault({ write: 'stated' })]],
  ['no secret file to hold', RAW_VARIANTS.bot, [claudeCode, vault({ 'read-secret': 'none' })]],
];

for (const [label, raw, targets] of RENDERED) {
  test(`TC-role-rights-03 the team is rendered: ${label}`, () => {
    assert.ok(render(raw, targets).has(VAULT_FILE));
  });
}

test('TC-role-rights-03 the team is rendered for claude-code alone', () => {
  assert.ok(render(secretSpec(), [claudeCode]).has('.claude/settings.json'));
});

test('the refusal gives the weakest answer of the agents', () => {
  const target = vault();
  const answers = (agent) => ({ ...target.rights.answers(agent), merge: { core: 'partly', reviewer: 'stated' }[agent.name] ?? 'enforced' });

  assert.throws(() => render(secretSpec(), [{ ...target, rights: { ...target.rights, answers } }]), { message: refusal('merge (stated)') });
});

const UNKNOWN = [
  [['merge', 'read-secrets'], secretSpec(), 'read-secrets'],
  [['merges', 'read-secrets'], RAW_VARIANTS.bot, 'merges, read-secrets'],
];

for (const [must, raw, named] of UNKNOWN) {
  test(`a right the target must enforce and no agent can have stops the render: ${named}`, () => {
    let rendered = 0;
    const target = vault();
    const counted = (one) => ({ ...one, files: (model) => { rendered += 1; return one.files(model); } });
    const misspelt = { ...target, rights: { ...target.rights, must } };

    assert.throws(() => render(raw, [counted(claudeCode), counted(misspelt)]), (error) => error instanceof SpecError && error.message === `The target vault must enforce rights that do not exist: ${named}. Nothing was written.`);
    assert.equal(rendered, 0);
  });
}

test('the known rights are those an agent of a team with a secret file has', () => {
  for (const { name, rights } of probed(secretSpec())) assert.deepEqual(Object.keys(rights).sort(), [...RIGHTS].sort(), name);
});
