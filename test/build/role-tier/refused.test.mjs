import { full, goCli } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { emptyRepo, removeTempFolders, runBuild } from '../../support.mjs';
import { statusOf } from '../../setup/kit-check/named-kit.mjs';

after(removeTempFolders);

const ofCore = (fields) => goCli({ core: fields });
const ofTester = (fields) => full({ 'qa-desktop': fields });

const TIER = 'must be one of light, main, strong.';
const BOTH = 'stands beside model: give one of the two.';
const EMPTY = 'must be a list that is not empty.';

const REFUSED = [
  ['the tier opus', ofCore({ tier: 'opus' }), `roles.core.tier ${TIER}`],
  ['an empty tier', ofCore({ tier: '' }), `roles.core.tier ${TIER}`],
  ['the tier null', ofCore({ tier: null }), `roles.core.tier ${TIER}`],
  ['a tier beside a model', ofCore({ tier: 'strong', model: 'opus' }), `roles.core.tier ${BOTH}`],
  ['an unknown kind of work', ofCore({ work: ['code', 'design'] }), 'roles.core.work[1] must be one of plan, code, review, test, mechanical.'],
  ['no kind of work', ofCore({ work: [] }), `roles.core.work ${EMPTY}`],
  ['a kind of work that is no list', ofCore({ work: 'code' }), `roles.core.work ${EMPTY}`],
  ['an unknown tier of a tester', ofTester({ tier: 'fast' }), `testers.qa-desktop.tier ${TIER}`],
  ['a tier beside a model of a tester', ofTester({ tier: 'strong', model: 'opus' }), `testers.qa-desktop.tier ${BOTH}`],
];

for (const [example, spec, line] of REFUSED) {
  test(`TC-role-tier-03 a spec is refused with nothing written: ${example}`, () => {
    const repo = emptyRepo();

    const built = runBuild(spec, repo);

    assert.deepEqual([built.status, built.stdout, built.stderr], [1, '', `team spec: ${line}\n`]);
    assert.equal(statusOf(repo), '');
  });
}
