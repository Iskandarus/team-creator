import { VARIANTS } from '../kit-profile/support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shippedProfile } from '../../../setup/kit-check/profile/shipped.mjs';
import { loop, otherKit } from '../kit-profile/own-words/support.mjs';
import { denying } from './matcher.mjs';
import { BASH_PATTERNS, LEFT, STOPPED, permissionsFor, rule, settingsFor } from './support.mjs';

const { deny } = permissionsFor(VARIANTS.bot);

for (const [kit, profile] of [['the shipped profile', shippedProfile()], ['the loop profile', loop()], ['the other kit', otherKit()]]) {
  test(`TC-settings-gaps-01 the deny list starts with the 41 entries of the contract in their order, and the settings credit no one, on ${kit}`, () => {
    const { permissions, ...rest } = settingsFor(VARIANTS.bot, { profile });

    assert.deepEqual(permissions.deny.slice(0, 41), BASH_PATTERNS.map(rule));
    assert.deepEqual(permissions.deny.filter((entry) => entry.endsWith(':*)')), []);
    assert.deepEqual(rest, { includeCoAuthoredBy: false, attribution: { commit: '', pr: '', commitTrailers: false } });
  });
}

for (const line of STOPPED) {
  test(`TC-settings-gaps-02 a force push, a push to main and a merge are denied: ${line}`, () => {
    assert.notDeepEqual(denying(deny, line), []);
  });
}

for (const line of LEFT) {
  test(`TC-settings-gaps-03 a push of a task's branch, a commit and a read are not denied: ${line}`, () => {
    assert.deepEqual(denying(deny, line), []);
  });
}
