import { VARIANTS } from '../../kit-profile/support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shippedProfile } from '../../../../setup/kit-check/profile/shipped.mjs';
import { loop, otherKit } from '../../kit-profile/own-words/support.mjs';
import { DENIED, permissionsFor } from '../support.mjs';

const KITS = [['the shipped profile', shippedProfile()], ['the loop profile', loop()], ['the other kit', otherKit()]];

const CHECK = { run: ['pwsh', '-NoProfile', '-File', 'scripts/check.ps1'] };
const ENTRY = 'Bash(pwsh -NoProfile -File scripts/check.ps1)';

const { always = [], ...areas } = VARIANTS.bot.checks;
const WITH_CHECK = { ...VARIANTS.bot, checks: { ...areas, always: [...always, CHECK] } };

for (const [kit, profile] of KITS) {
  test(`TC-deny-other-tools-01 the settings deny the 98 entries of the contract in their order, on ${kit}`, () => {
    const { deny } = permissionsFor(VARIANTS.bot, { profile });

    assert.deepEqual(deny, DENIED);
    assert.equal(deny.length, 98);
    assert.equal(new Set(deny).size, 98);
    assert.deepEqual(deny.filter((entry) => entry.endsWith(':*)')), []);
  });

  test(`TC-deny-other-tools-06 a check written for PowerShell is allowed from Bash alone, as its exact line, on ${kit}`, () => {
    const before = permissionsFor(VARIANTS.bot, { profile }).allow;
    const { allow } = permissionsFor(WITH_CHECK, { profile });

    assert.deepEqual(allow.filter((entry) => !before.includes(entry)), [ENTRY]);
    assert.deepEqual(allow.filter((entry) => entry !== ENTRY), before);
    assert.deepEqual(allow.filter((entry) => !entry.startsWith('Bash(')), []);
  });
}
