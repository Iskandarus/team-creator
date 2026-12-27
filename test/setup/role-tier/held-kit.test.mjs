import { commitTexts } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ROLE_TIER, RULES, configIn, goCli, tierTree } from '../../build/role-tier/support.mjs';
import { OWNERS_KIT, buildAt, proposeAt, versionedKit } from '../../build/kit-version/support.mjs';
import { git, projectWithOrigin, removeTempFolders } from '../../support.mjs';
import { namedKitEnvironment } from '../kit-check/named-kit.mjs';
import { mergeBranch } from '../kit-version/support.mjs';
import { LOCK, namedSetup } from '../named-kit/support.mjs';
import { runSetup } from '../support.mjs';

after(removeTempFolders);

const HELD = {
  'whose loader reads the tier and whose description does not name it': { source: OWNERS_KIT, tag: 'v15' },
  'whose lock spells its source another way': { source: 'ssh://git@github.com/Iskandarus/autopilot-kit.git', tag: 'v16' },
};

let made;

/** The stand-in whose v15 and v16 read the tier and whose v16 alone names the field, made once. */
const kit = () => (made ??= versionedKit({ v15: tierTree(undefined), v16: tierTree(ROLE_TIER) }));

/** A project whose main holds the kit of `lock`: its lock and its file that reads the tier of a role. */
function projectOn(lock) {
  const project = projectWithOrigin({ gitignore: '.claude/*\n' });
  commitTexts(project.repo, { [LOCK]: `${JSON.stringify({ ...lock, files: {} })}\n`, [RULES]: git(['show', `${lock.tag}:kit/${RULES}`], kit().bare) });
  return project;
}

for (const [name, lock] of Object.entries(HELD)) {
  test(`a team with a tier is built, proposed, merged and set up on an installed kit ${name}, and a later setup needs no source of the kit`, async () => {
    const project = projectOn(lock);
    const { repo } = project;

    const built = buildAt(repo, goCli({ core: { tier: 'strong' } }), kit().url);
    assert.equal(built.status, 0, built.stderr);
    assert.equal(configIn(repo).roles.core.tier, 'strong');
    const proposed = proposeAt(repo, kit().url);
    assert.equal(proposed.status, 0, proposed.stderr);
    mergeBranch(project, 'creator/build-team');
    const fake = namedSetup({ standIn: kit().url });
    const first = await runSetup(repo, fake.env);
    const second = await runSetup(repo, namedKitEnvironment(fake.env).env);

    assert.equal(first.status, 0, first.stderr);
    assert.equal(second.status, 0, second.stderr);
  });
}
