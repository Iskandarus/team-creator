import { KIT, agentsIn, bannedIn, builtConfig, emptyRepo, git, giveBoardToCome, kitSkillDocLinks, removeTempFolders, runBuild, runFormCheck, sectionOf, specOf } from './support.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { loadConfig } from '../.kit/kit/scripts/autopilot/config/load.mjs';

after(removeTempFolders);

const EVERY_TEAM = ['test-designer', 'reviewer', 'fixer'];
const TEAM_FILES = ['CLAUDE.md', '.claude/settings.json', '.mcp.json', '.github/pull_request_template.md', '.github/ISSUE_TEMPLATE/task.md'];

function rendered(name) {
  const repo = emptyRepo();
  const result = runBuild(specOf(name), repo);
  assert.equal(result.status, 0, result.stderr);
  return { repo, written: JSON.parse(result.stdout).written };
}

describe('TC-autopilot-creator-03 renders a generic team for three other stacks', () => {
  const stacks = {
    'go-cli': { roles: { core: ['cmd/', 'internal/'], docs: ['docs/'] }, secrets: [] },
    'python-pipeline': { roles: { data: ['pipeline/', 'tests/'] }, secrets: ['WAREHOUSE_PASSWORD'] },
    'web-front-end': { roles: { web: ['web/'], ops: ['scripts/', '.githooks/'], design: ['docs/design/'] }, secrets: [] },
  };

  for (const [name, expected] of Object.entries(stacks)) {
    test(`TC-autopilot-creator-03 ${name}`, () => {
      const { repo, written } = rendered(name);

      assert.deepEqual(agentsIn(repo), [...Object.keys(expected.roles), ...EVERY_TEAM].sort());

      const config = builtConfig(repo);
      assert.deepEqual(Object.fromEntries(Object.entries(config.roles).map(([role, { folders }]) => [role, folders])), expected.roles);
      assert.equal(config.deviceCheck.kind, 'none');
      assert.deepEqual(config.secretVariables, expected.secrets);

      for (const path of [...TEAM_FILES, ...kitSkillDocLinks()]) assert.ok(existsSync(join(repo, path)), `${path} is missing`);

      for (const path of written) assert.deepEqual(bannedIn(readFileSync(join(repo, path), 'utf8')), [], `${path} names the first project`);

      giveBoardToCome(repo);
      git(['add', '-A'], repo);
      const form = runFormCheck(repo);
      assert.equal(form.status, 0, form.stdout);
      assert.match(form.stdout, /Repo form is clean\./);
    });
  }

  test('TC-autopilot-creator-03 the kit skills link to the workflow docs the build renders', () => {
    assert.deepEqual(kitSkillDocLinks(), [
      'docs/ops/service.md',
      'docs/workflow/autopilot.md',
      'docs/workflow/autopilot/failure-block.md',
      'docs/workflow/autopilot/relay.md',
      'docs/workflow/autopilot/run-journal.md',
      'docs/workflow/autopilot/testers.md',
      'docs/workflow/team.md',
      'docs/workflow/test-cases.md',
    ]);
  });
});

test('TC-autopilot-creator-04 renders the worked example as the first project has it', () => {
  const { repo } = rendered('worked-example');

  assert.deepEqual(agentsIn(repo), ['design', 'docs', 'fixer', 'flutter', 'ops', 'qa-desktop', 'qa-mobile', 'reviewer', 'supabase', 'test-designer']);

  const config = builtConfig(repo);
  const kit = loadConfig(KIT);
  assert.deepEqual(config.roles, kit.roles);
  assert.deepEqual(config.deviceCheck, { kind: 'emulator', serial: 'emulator-5554' });
  assert.deepEqual(config.deviceCheck, kit.deviceCheck);
  assert.deepEqual(config.decisionFiles, kit.decisionFiles);

  const cases = readFileSync(join(repo, 'docs', 'workflow', 'test-cases.md'), 'utf8');
  assert.match(cases, /`device-windows`/);
  assert.match(cases, /`device-android`/);

  const security = sectionOf(readFileSync(join(repo, '.claude', 'agents', 'reviewer.md'), 'utf8'), 'Security paths');
  assert.match(security, /migrations/);
  assert.match(security, /RLS/);
});

test('a role folder inside another role folder is left out of the outer role, so each folder has one only author', () => {
  const spec = specOf('go-cli');
  const web = { folders: ['internal/web/'], title: 'web engineer', description: 'Works in internal/web/', duties: 'the status page', reason: 'the page needs its writer' };
  const repo = emptyRepo();
  assert.equal(runBuild({ ...spec, roles: { ...spec.roles, web } }, repo).status, 0);

  const core = readFileSync(join(repo, '.claude', 'agents', 'core.md'), 'utf8');
  assert.match(core, /the only author in `cmd\/` and `internal\/` outside `internal\/web\/` of `web`\./);
  assert.match(core, /You write only in `cmd\/` and `internal\/` outside `internal\/web\/` of `web`\./);
  assert.match(readFileSync(join(repo, '.claude', 'agents', 'web.md'), 'utf8'), /the only author in `internal\/web\/`\./);
  const team = readFileSync(join(repo, 'docs', 'workflow', 'team.md'), 'utf8');
  assert.match(team, /- `core` writes `cmd\/` and `internal\/` outside `internal\/web\/` of `web` and is the only one who does/);
  assert.match(team, /- `web` writes `internal\/web\/` and is the only one who does/);
});

describe('the review and the model of a role reach the configuration', () => {
  const build = (spec) => {
    const repo = emptyRepo();
    return { repo, result: runBuild(spec, repo) };
  };
  const agentModel = (repo, role) => /^model: (\w+)$/m.exec(readFileSync(join(repo, '.claude', 'agents', `${role}.md`), 'utf8'))[1];

  test('TC-creator-role-review-01 writes the review and the model a spec gives', () => {
    const spec = specOf('go-cli');
    spec.roles.core = { ...spec.roles.core, review: 'lead', model: 'opus' };
    spec.roles.docs = { ...spec.roles.docs, review: 'reviewer', model: 'haiku' };
    const { repo, result } = build(spec);

    assert.equal(result.status, 0, result.stderr);
    const written = JSON.parse(readFileSync(join(repo, 'autopilot.config.json'), 'utf8'));
    assert.deepEqual([written.roles.core.review, written.roles.core.model], ['lead', 'opus']);
    assert.deepEqual([written.roles.docs.review, written.roles.docs.model], ['reviewer', 'haiku']);
    const loaded = builtConfig(repo).roles;
    assert.deepEqual([loaded.core.review, loaded.core.model], ['lead', 'opus']);
  });

  test('TC-creator-role-review-02 writes reviewer and sonnet for a role that gives neither', () => {
    const spec = specOf('go-cli');
    const { repo, result } = build(spec);

    assert.equal(result.status, 0, result.stderr);
    const written = JSON.parse(readFileSync(join(repo, 'autopilot.config.json'), 'utf8'));
    assert.deepEqual(written.roles.core, { folders: ['cmd/', 'internal/'], description: spec.roles.core.description, model: 'sonnet', review: 'reviewer' });
    assert.equal(builtConfig(repo).roles.core.review, 'reviewer');
    assert.equal(builtConfig(repo).roles.core.model, 'sonnet');
  });

  test('TC-creator-role-review-05 renders the review of the first project for its worked example', () => {
    const { repo, result } = build(specOf('worked-example'));

    assert.equal(result.status, 0, result.stderr);
    const { roles } = builtConfig(repo);
    for (const name of ['ops', 'design', 'docs']) assert.equal(roles[name].review, 'lead', name);
    for (const name of ['flutter', 'supabase']) assert.equal(roles[name].review, 'reviewer', name);
    assert.deepEqual(roles, loadConfig(KIT).roles);
  });

  test('TC-creator-role-review-06 gives each role the model of its agent file', () => {
    const { repo, result } = build(specOf('worked-example'));

    assert.equal(result.status, 0, result.stderr);
    const { roles } = builtConfig(repo);
    const expected = { docs: 'haiku', flutter: 'sonnet', supabase: 'sonnet', ops: 'sonnet', design: 'sonnet' };
    for (const [name, model] of Object.entries(expected)) {
      assert.equal(roles[name].model, model, name);
      assert.equal(agentModel(repo, name), model, name);
    }
  });
});

test('the spec gives the configuration its secret files and the security paths that name paths, and the reviewer every security name', () => {
  const spec = specOf('go-cli');
  const securityPaths = ['the release tag', { name: 'the file writer', paths: ['internal/write/', 'cmd/csvtidy/main.go'] }];
  const repo = emptyRepo();
  const result = runBuild({ ...spec, secretFiles: ['config/local.env'], securityPaths }, repo);
  assert.equal(result.status, 0, result.stderr);

  const config = builtConfig(repo);
  assert.deepEqual(config.secretFiles, ['config/local.env']);
  assert.deepEqual(config.securityPaths, [{ name: 'the file writer', paths: ['internal/write/', 'cmd/csvtidy/main.go'] }]);
  const security = sectionOf(readFileSync(join(repo, '.claude', 'agents', 'reviewer.md'), 'utf8'), 'Security paths');
  assert.match(security, /the release tag/);
  assert.match(security, /the file writer/);
});

test('a spec with security phrases alone gives the configuration no security paths, and a security path without paths is refused', () => {
  const spec = specOf('go-cli');
  const repo = emptyRepo();
  assert.equal(runBuild(spec, repo).status, 0);
  assert.deepEqual(builtConfig(repo).securityPaths, []);
  assert.deepEqual(builtConfig(repo).secretFiles, []);

  const refused = runBuild({ ...spec, securityPaths: [{ name: 'the file writer', paths: [] }] }, emptyRepo());
  assert.equal(refused.status, 1);
  assert.match(refused.stdout + refused.stderr, /securityPaths\[0\]\.paths/);
});

test('the merge rule says the owner merges whatever words the owner gave for it', () => {
  const repo = emptyRepo();
  const spec = specOf('go-cli');
  const merges = 'The owner presses the Merge button, squash only, so each task becomes one commit';

  const result = runBuild({ ...spec, owner: { ...spec.owner, merges } }, repo);

  assert.equal(result.status, 0, result.stderr);
  const claude = readFileSync(join(repo, 'CLAUDE.md'), 'utf8');
  assert.match(claude, /only the owner merges\. The owner presses the Merge button, squash only/);
});
