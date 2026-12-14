import { buildOn, forkSpec, goProject, proposeOn } from './support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { FORK_TEMPLATE_LINE, RELAY, forkKit, hasCreatorFolder, statusOf } from '../../setup/kit-check/named-kit.mjs';
import { builtConfig, git, removeTempFolders } from '../../support.mjs';

after(removeTempFolders);

let fork;
const forkOnce = () => (fork ??= forkKit((tree) => tree.remove(RELAY)));
const PULL_REQUEST = '.github/pull_request_template.md';

test('TC-described-kit-06 a fork without an optional part of the default kit gets its team when its profile says so', () => {
  const kit = forkOnce();
  const { repo } = goProject();

  const built = buildOn(repo, forkSpec(kit, { longRuns: 'lacks' }));
  const config = builtConfig(repo);
  const proposed = proposeOn(repo);

  assert.equal(built.status, 0, built.stderr);
  assert.equal(proposed.status, 0, proposed.stderr);
  const answer = JSON.parse(built.stdout);
  assert.equal(config.hooksPath, '.githooks');
  assert.deepEqual([answer.written.includes(PULL_REQUEST), answer.written.includes('docs/workflow/autopilot/relay.md')], [true, false]);
  assert.ok(git(['show', `creator/build-team:${PULL_REQUEST}`], repo).endsWith(`\n${FORK_TEMPLATE_LINE}`));
  assert.equal(JSON.parse(proposed.stdout.split('\n')[0]).form, 'clean');
  assert.equal(answer.kitCommit, kit.commit);
  assert.ok(proposed.pulls[0].body.includes(`- The team runs on the kit \`${kit.url}\` at \`v3\`, the commit \`${kit.commit}\`. A static check`));
});

test('TC-described-kit-06 the same fork named without a profile is still held to the fixed list', () => {
  const kit = forkOnce();
  const { repo } = goProject();
  const spec = forkSpec(kit);

  const run = buildOn(repo, { ...spec, kit: { source: spec.kit.source, ref: spec.kit.ref } });

  assert.deepEqual([run.status, run.stdout], [1, '']);
  assert.equal(run.stderr, `the kit at v3 of ${kit.url} is not fit to build a team, and nothing was written; it lacks:\n- scripts/autopilot/relay.mjs\n`);
  assert.deepEqual([statusOf(repo), hasCreatorFolder(repo)], ['', false]);
});

test('the hooks folder goes to the role of scripts/ only when the described kit ships that folder', () => {
  const kit = forkOnce();
  const docsOn = (capabilities) => {
    const spec = forkSpec(kit, { longRuns: 'lacks', ...capabilities });
    const { repo } = goProject();
    const built = buildOn(repo, { ...spec, roles: { ...spec.roles, docs: { ...spec.roles.docs, folders: ['docs/', 'scripts/'] } } });
    assert.equal(built.status, 0, built.stderr);
    return [JSON.parse(built.stdout).hooksFolderAddedTo, JSON.parse(readFileSync(join(repo, 'autopilot.config.json'), 'utf8')).roles.docs.folders];
  };

  assert.deepEqual(docsOn({}), ['docs', ['docs/', 'scripts/', '.githooks/']]);
  assert.deepEqual(docsOn({ commitHooks: 'lacks' }), [null, ['docs/', 'scripts/']]);
});
