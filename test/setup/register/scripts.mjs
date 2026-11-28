// A stand-in of the service repository holding the add-project scripts, and the git environments that reach it or find no repository at all.

import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pinned } from '../../../scripts/kit/fetch.mjs';
import { git, tempFolder } from '../../support.mjs';

export const SERVICE_URL = pinned().addProject.source;
export const CHECK_SH = 'service check';

const commitIdentity = ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.autocrlf=false'];

/** A repository with `scripts/add-project/check.sh` at its one commit, and that commit. */
export function serviceRepository() {
  const path = join(tempFolder('service-'), 'autopilot');
  mkdirSync(join(path, 'scripts', 'add-project'), { recursive: true });
  git(['init', '-q', '-b', 'main'], path);
  git(['config', 'uploadpack.allowAnySHA1InWant', 'true'], path);
  writeFileSync(join(path, 'scripts', 'add-project', 'check.sh'), CHECK_SH);
  git(['add', '-A'], path);
  execFileSync('git', [...commitIdentity, 'commit', '-q', '-m', 'service'], { cwd: path });
  return { path, commit: git(['rev-parse', 'HEAD'], path) };
}

/** The git variables under which the service URL means `target`; a missing `target` is a service this machine cannot read. */
export function serviceGit(target) {
  const config = join(tempFolder('gitconfig-'), 'gitconfig');
  git(['config', '--file', config, `url.${target.replaceAll('\\', '/')}.insteadOf`, SERVICE_URL], tempFolder('git-cwd-'));
  return { GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0', GIT_CONFIG_GLOBAL: config };
}

export const noServiceGit = () => serviceGit(join(tempFolder('no-service-'), 'no-such-service'));

/** The add-project folder of a registration run, the commit it asks for and the git variables it runs with. */
export const scriptsRun = ({ into = tempFolder('add-project-'), commit, git: variables }) => ({ args: ['--add-project-into', into, '--add-project-ref', commit], env: variables, into });

let reachable;

/** A run whose service repository is a stand-in it can read, made once per test file. */
export function reachableScripts() {
  if (!reachable) {
    const service = serviceRepository();
    reachable = scriptsRun({ commit: service.commit, git: serviceGit(service.path) });
  }
  return reachable;
}
