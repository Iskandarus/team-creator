import { emptyRepo, git, removeTempFolders, runBuild, specOf } from '../support.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { missingWorktreeInputs } from '../../build/spec/project/worktree-inputs.mjs';

after(removeTempFolders);

const JNI = 'app/android/app/src/main/jniLibs/**/*.so';
const IGNORE = '**/*.so\nlocal.properties\napp/dart_defines.json\n';
const FETCH = "$jniRoot = Join-Path $appRoot 'android/app/src/main/jniLibs'\n";

/** A Flutter-like project with no native library, local SDK path or defines file in git. */
function flutterProject(files = {}) {
  const repo = emptyRepo();
  const all = {
    '.gitignore': IGNORE,
    'app/android/settings.gradle.kts': 'include(":app")\n',
    'app/android/app/src/main/AndroidManifest.xml': '<manifest/>\n',
    'app/dart_defines.example.json': '{}\n',
    'app/tool/fetch_native.ps1': FETCH,
    ...files,
  };
  for (const [path, text] of Object.entries(all)) {
    if (text === null) continue;
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), text);
  }
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', 'Start the app'], repo);
  return repo;
}

test('a worktree gets the native libraries a tracked script puts into jniLibs, the local SDK path and the defines file with a template', () => {
  const repo = flutterProject();
  assert.deepEqual(missingWorktreeInputs(repo, [], ['app/dart_defines.json']), ['app/dart_defines.json', 'app/android/local.properties', JNI]);
  assert.deepEqual(missingWorktreeInputs(repo, ['app/dart_defines.json', JNI], ['app/dart_defines.json']), ['app/android/local.properties']);
});

test('no jniLibs entry when no tracked script names the folder, or when git carries the libraries', () => {
  assert.deepEqual(missingWorktreeInputs(flutterProject({ 'app/tool/fetch_native.ps1': null }), []), ['app/android/local.properties']);
  assert.deepEqual(missingWorktreeInputs(flutterProject({ '.gitignore': 'local.properties\n', 'app/android/app/src/main/jniLibs/arm64-v8a/libtd.so': 'so' }), []), ['app/android/local.properties']);
  assert.deepEqual(missingWorktreeInputs(flutterProject({ '.gitignore': '' }), [], ['app/dart_defines.json']), []);
});

test('the build adds the missing worktree inputs to the configuration and names them', () => {
  const repo = flutterProject();
  const spec = { ...specOf('worked-example'), worktrees: { folder: '../tgrm-wt', copy: ['app/dart_defines.json', 'app/android/local.properties'] } };
  const result = JSON.parse(runBuild(spec, repo).stdout);

  assert.deepEqual(result.worktreeCopyAdded, [JNI]);
  assert.deepEqual(JSON.parse(readFileSync(join(repo, 'autopilot.config.json'), 'utf8')).worktrees.copy, ['app/dart_defines.json', 'app/android/local.properties', JNI]);
});
