#!/usr/bin/env node
// The registration step after the setup: the add-project block with the board's number and the owner's steps, then the check of the service with the project's own token.
// With the bot channel it first puts the pinned add-project scripts of the service into the add-project folder (.kit/ of the creator).
//   node setup/register/register.mjs [--target <project folder>] [--add-project-into <folder>] [--add-project-ref <commit>]
// Exits as scripts/add-project/check.sh does: 0 registered, 1 not registered, a variable unset or the add-project scripts out of reach, 2 when the service does not answer.

import { readFileSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { useConfig } from '../../.kit/kit/scripts/autopilot/config/active.mjs';
import { settingsFromEnvironment } from '../../.kit/kit/scripts/autopilot/service/api.mjs';
import { SPEC_COPY } from '../../build/build.mjs';
import { gitCommonDir, repositoryRoot } from '../../build/git.mjs';
import { addProjectLines } from '../../build/render/add-project.mjs';
import { configOf } from '../../build/render/config.mjs';
import { SpecError } from '../../build/spec/fields.mjs';
import { validSpec } from '../../build/spec/validate.mjs';
import { AddProjectError, fetchAddProject, pinned } from '../../scripts/kit/fetch.mjs';
import { SetupError, setupState } from '../state.mjs';
import { ownerSteps, projectName, registrationBlock } from './block.mjs';
import { checkRegistration } from './health.mjs';

export const REGISTER = fileURLToPath(import.meta.url);
const CREATOR = fileURLToPath(new URL('../../', import.meta.url));

/** The pinned add-project scripts of the service and the folder they go into. */
export function pinnedScripts(into = join(CREATOR, '.kit'), commit = pinned().addProject.ref) {
  return { into, source: pinned().addProject.source, commit };
}

const repositoryName = (source) => source.replace(/^.*github\.com[/:]/, '').replace(/\.git$/, '');

const unreadableLine = ({ source, commit }) => `The bot channel needs the add-project scripts of ${source} at ${commit}, and this machine cannot read that repository: sign in to git with an account that can read ${repositoryName(source)}, then run the registration again.`;

function withoutToken(env, spec) {
  const rest = { ...env };
  delete rest[spec.service.tokenVariable];
  return rest;
}

function ensureScripts(scripts, env) {
  try {
    fetchAddProject({ ...scripts, env });
  } catch (error) {
    if (!(error instanceof AddProjectError)) throw error;
    throw new SetupError(error.reason === 'unreadable' ? unreadableLine(error) : error.message);
  }
}

const checkHeading = (spec) => `The check, with ${spec.service.tokenVariable}:`;

function teamSpec(common) {
  let raw;
  try {
    raw = JSON.parse(readFileSync(join(common, SPEC_COPY), 'utf8'));
  } catch {
    throw new SetupError('No team was built here: run the build, the propose and the setup steps first.');
  }
  try {
    return validSpec(raw);
  } catch (error) {
    if (error instanceof SpecError) throw new SetupError(error.message);
    throw error;
  }
}

/** Hands the owner the block and the steps of the project at `root`, checks its registration and answers the exit code of the check. */
export async function register(root, { env = process.env, say = console.log, scripts = pinnedScripts() } = {}) {
  const common = gitCommonDir(root);
  const spec = teamSpec(common);
  if (spec.owner.channel !== 'bot') {
    say(addProjectLines(spec)[0]);
    return 0;
  }
  const board = setupState(common).state.board?.number;
  if (!board) throw new SetupError('The board does not exist yet: run the setup first, since the block names its number.');
  ensureScripts(scripts, withoutToken(env, spec));
  const name = projectName(spec);
  useConfig(configOf(spec).config);
  for (const line of [`Register ${name} in the autopilot service, on board ${board}:`, '', ...registrationBlock(spec, board), '', "The owner's steps:", ...ownerSteps(spec), '', checkHeading(spec)]) say(line);
  const { code, lines } = await checkRegistration({ name, board, settings: settingsFromEnvironment(env) });
  for (const line of lines) say(line);
  return code;
}

function option(args, name, fallback) {
  const at = args.indexOf(name);
  return at === -1 ? fallback : args[at + 1];
}

async function main(args) {
  const root = repositoryRoot(resolve(option(args, '--target', '.')));
  if (root === null) {
    console.error('The target is not a git repository.');
    return 1;
  }
  try {
    const into = option(args, '--add-project-into', undefined);
    return await register(root, { scripts: pinnedScripts(into && resolve(into), option(args, '--add-project-ref', undefined)) });
  } catch (error) {
    if (!(error instanceof SetupError)) throw error;
    console.error(error.message);
    return 1;
  } finally {
    useConfig(null);
  }
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) process.exitCode = await main(process.argv.slice(2));
