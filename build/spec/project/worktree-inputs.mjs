// The files a fresh worktree needs that git does not carry, read from the project: the native libraries a tracked script puts into an Android module's jniLibs folder, the local SDK path of a Gradle build, and a secret file whose template git tracks.

import { posix } from 'node:path';
import { ignoredNames, ignoredPaths, trackedFiles, tryGit } from '../../git.mjs';

const SCRIPTS = ['*.ps1', '*.sh', '*.bash', '*.cmd', '*.bat', '*.py', '*.mjs', '*.cjs', '*.js', '*.ts', '*.rb', '*.gradle', '*.kts'];
const MANIFEST = /^(?:(.*)\/)?src\/main\/AndroidManifest\.xml$/;
const GRADLE_SETTINGS = /^(?:(.*)\/)?settings\.gradle(?:\.kts)?$/;
const join = (folder, name) => (folder ? `${folder}/${name}` : name);

/** Whether a tracked script names `word`. */
function scriptNames(root, word) {
  const result = tryGit(['grep', '-l', '-F', word, '--', ...SCRIPTS], root);
  return result.ok && result.stdout !== '';
}

function nativeLibraries(root, tracked) {
  if (!scriptNames(root, 'jniLibs')) return [];
  return tracked.flatMap((path) => {
    const module = MANIFEST.exec(path);
    if (!module) return [];
    const folder = join(module[1], 'src/main/jniLibs');
    if (tracked.some((file) => file.startsWith(`${folder}/`) && file.endsWith('.so'))) return [];
    return ignoredPaths(root, [`${folder}/arm64-v8a/libprobe.so`]).length > 0 ? [`${folder}/**/*.so`] : [];
  });
}

function localSdkPaths(root, tracked) {
  return tracked.flatMap((path) => {
    const build = GRADLE_SETTINGS.exec(path);
    if (!build) return [];
    const file = join(build[1], 'local.properties');
    return !tracked.includes(file) && ignoredPaths(root, [file]).length > 0 ? [file] : [];
  });
}

const templatesOf = (file) => {
  const { dir, name, ext } = posix.parse(file);
  return ['example', 'template', 'sample'].flatMap((kind) => [join(dir, `${name}.${kind}${ext}`), join(dir, `${file.split('/').pop()}.${kind}`)]);
};

function secretFilesWithTemplates(root, tracked, secretFiles) {
  return secretFiles.filter((file) => !tracked.includes(file) && templatesOf(file).some((template) => tracked.includes(template)) && ignoredNames(root, [file]).length > 0);
}

/** The worktree copy entries the project at `root` needs and `copy` lacks. */
export function missingWorktreeInputs(root, copy, secretFiles = []) {
  const tracked = trackedFiles(root);
  const found = [...secretFilesWithTemplates(root, tracked, secretFiles), ...localSdkPaths(root, tracked), ...nativeLibraries(root, tracked)];
  return [...new Set(found)].filter((entry) => !copy.includes(entry));
}

/** `raw` with the missing worktree inputs added to `worktrees.copy`, and the entries it added; a spec without a copy list is left to validation. */
export function withWorktreeInputs(raw, root) {
  const copy = raw?.worktrees?.copy;
  if (!Array.isArray(copy)) return { spec: raw, added: [] };
  const secretFiles = Array.isArray(raw.secretFiles) ? raw.secretFiles.filter((file) => typeof file === 'string') : [];
  const added = missingWorktreeInputs(root, copy, secretFiles);
  return added.length === 0 ? { spec: raw, added } : { spec: { ...raw, worktrees: { ...raw.worktrees, copy: [...copy, ...added] } }, added };
}
