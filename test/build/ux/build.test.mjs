import { CLONE, git, projectWithOrigin, removeTempFolders, runBuild, runPropose, specOf } from '../../support.mjs';
import { PROFILE, UX, uiSpec } from './support.mjs';
import { TEAM_RECORD, recordAt, sectionText, sha256, shown } from '../../edit/support.mjs';
import { setupEnvironment } from '../../setup/support.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { teamFiles } from '../../../build/render/files.mjs';
import { validSpec } from '../../../build/spec/validate.mjs';
import { validProfile } from '../../../setup/kit-check/profile/format.mjs';

after(removeTempFolders);

const BRANCH = 'creator/build-team';

function builtAndProposed(spec, project = projectWithOrigin()) {
  const built = runBuild(spec, project.repo);
  assert.equal(built.status, 0, built.stderr);
  const fake = setupEnvironment();
  const proposed = runPropose(project.repo, fake.env);
  assert.equal(proposed.status, 0, proposed.stderr);
  const changed = git(['diff', '--name-only', `main...${BRANCH}`], project.repo).split('\n');
  return { ...project, result: JSON.parse(built.stdout), changed, body: fake.model().pulls[0].body };
}

const bulletsOf = (text, heading) => {
  const start = text.indexOf(`## ${heading}\n`);
  assert.notEqual(start, -1, `no heading ${heading}`);
  const next = text.indexOf('\n## ', start + 3);
  return text.slice(start, next === -1 ? undefined : next).split('\n').slice(1).filter(Boolean);
};

test('TC-ux-profile-01 the profile of a team with a UI is a file of its pull request', () => {
  const { repo, result, body } = builtAndProposed(uiSpec());

  const profile = shown(repo, BRANCH, PROFILE);
  assert.notEqual(profile, null, 'no profile on the branch');
  assert.equal(shown(repo, 'main', PROFILE), null);
  const text = profile.toString('utf8');
  assert.deepEqual(bulletsOf(text, 'Users'), UX.users.map((user) => `- ${user}`));
  assert.deepEqual(bulletsOf(text, 'Main scenarios'), UX.scenarios.map((scenario, index) => `${index + 1}. ${scenario}`));
  assert.deepEqual(bulletsOf(text, 'Platforms'), ['- web', '- android']);
  assert.ok(result.written.includes(PROFILE));
  assert.ok(body.includes(`\`${PROFILE}\``), body);
  const record = recordAt(repo, BRANCH);
  assert.deepEqual(record.spec.ux, UX);
  assert.equal(record.files[PROFILE], sha256(profile));
  assert.equal(git(['status', '--porcelain', '--untracked-files=all'], repo), '');
});

test('TC-ux-profile-01 a team on a described kit gets the profile too', () => {
  const kit = validProfile(JSON.parse(readFileSync(join(CLONE, 'specs', 'kits', 'spec-kit.json'), 'utf8')));

  const files = teamFiles(validSpec(uiSpec()), { profile: kit });

  assert.match(files.get(PROFILE) ?? '', /^## Main scenarios$/m);
});

test('TC-ux-profile-04 a project without a UI gets no profile, whether its spec says so or not', () => {
  const silent = builtAndProposed(specOf('web-front-end'));
  const said = builtAndProposed({ ...specOf('web-front-end'), ui: false });

  for (const { repo } of [silent, said]) assert.equal(git(['ls-tree', '-r', '--name-only', BRANCH, '--', 'docs/ux'], repo), '');
  assert.deepEqual(said.changed, silent.changed);
  for (const path of silent.changed.filter((item) => item !== TEAM_RECORD)) assert.deepEqual(shown(said.repo, BRANCH, path), shown(silent.repo, BRANCH, path), path);
  assert.deepEqual(recordAt(said.repo, BRANCH).files, recordAt(silent.repo, BRANCH).files);
});

test('TC-ux-profile-06 a profile the project already tracks stays as it is', () => {
  const project = projectWithOrigin();
  const own = '# Our users\n';
  mkdirSync(join(project.repo, 'docs', 'ux'), { recursive: true });
  writeFileSync(join(project.repo, PROFILE), own);
  git(['add', '.'], project.repo);
  git(['commit', '-q', '-m', 'Say who the users are'], project.repo);
  git(['push', '-q', 'origin', 'main'], project.repo);

  const { repo, result, body } = builtAndProposed(uiSpec(), project);

  assert.ok(result.kept.includes(PROFILE), result.kept.join(', '));
  assert.equal(shown(repo, BRANCH, PROFILE).toString('utf8'), own);
  assert.equal(recordAt(repo, BRANCH).files[PROFILE], undefined);
  assert.ok(sectionText(body, 'Files the project already had, kept as they are').includes(`\`${PROFILE}\``), body);
});
