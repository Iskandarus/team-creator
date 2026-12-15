import { VARIANTS } from '../../kit-profile/support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shippedProfile } from '../../../../setup/kit-check/profile/shipped.mjs';
import { loop, otherKit } from '../../kit-profile/own-words/support.mjs';
import { BASH_DENIED, permissionsFor, settingsFor } from '../support.mjs';

const KITS = [['the shipped profile', shippedProfile()], ['the loop profile', loop()], ['the other kit', otherKit()]];

const MERGE_TOOLS = ['mcp__github__merge_pull_request', 'mcp__*__merge_pull_request'];
const SWITCH = 'CLAUDE_CODE_USE_POWERSHELL_TOOL';

const CHECK = { run: ['pwsh', '-NoProfile', '-File', 'scripts/check.ps1'] };
const ENTRY = 'Bash(pwsh -NoProfile -File scripts/check.ps1)';

const { always = [], ...areas } = VARIANTS.bot.checks;
const WITH_CHECK = { ...VARIANTS.bot, checks: { ...areas, always: [...always, CHECK] } };

const namesPowerShell = (entry) => /^powershell(?:\(|$)/i.test(entry);

/** The `env` blocks of `value`, wherever they stand in it. */
const envsOf = (value) => (value === null || typeof value !== 'object' ? [] : Object.entries(value).flatMap(([key, inner]) => [...(key === 'env' ? [inner] : []), ...envsOf(inner)]));

const switchedOn = (settings) => envsOf(settings).filter((env) => env !== null && typeof env === 'object' && SWITCH in env);

for (const [kit, profile] of KITS) {
  test(`TC-deny-other-tools-01 the settings deny the 41 Bash entries in their order and the merge tool of an MCP server, on ${kit}`, () => {
    const { deny } = permissionsFor(VARIANTS.bot, { profile });

    assert.deepEqual(deny, [...BASH_DENIED, ...MERGE_TOOLS]);
    assert.equal(deny.length, 43);
    assert.equal(new Set(deny).size, 43);
    assert.deepEqual(deny.filter((entry) => entry.endsWith(':*)')), []);
  });

  test(`TC-deny-other-tools-02 no entry names the PowerShell tool and no env turns it on, on ${kit}`, () => {
    const settings = settingsFor(VARIANTS.bot, { profile });
    const { allow = [], deny = [], ask = [] } = settings.permissions;

    assert.deepEqual([...allow, ...deny, ...ask].filter(namesPowerShell), []);
    assert.deepEqual(switchedOn(settings), []);
  });

  test(`TC-deny-other-tools-04 a check written for PowerShell is allowed from Bash alone, as its exact line, on ${kit}`, () => {
    const before = permissionsFor(VARIANTS.bot, { profile }).allow;
    const { allow } = permissionsFor(WITH_CHECK, { profile });

    assert.deepEqual(allow.filter((entry) => !before.includes(entry)), [ENTRY]);
    assert.deepEqual(allow.filter((entry) => entry !== ENTRY), before);
    assert.deepEqual(allow.filter((entry) => !entry.startsWith('Bash(')), []);
  });
}

test('the checks of case 02 find a PowerShell entry in any case and the switch in an env block', () => {
  assert.deepEqual(['PowerShell', 'PowerShell(git push *)', 'powershell(x)', 'POWERSHELL', 'Bash(pwsh -File x.ps1)', 'PowerShellTool', 'mcp__powershell__run'].filter(namesPowerShell), ['PowerShell', 'PowerShell(git push *)', 'powershell(x)', 'POWERSHELL']);
  assert.deepEqual(switchedOn({ env: { [SWITCH]: '1' } }), [{ [SWITCH]: '1' }]);
  assert.deepEqual(switchedOn({ permissions: { deny: [] }, env: { OTHER: '1' } }), []);
});
