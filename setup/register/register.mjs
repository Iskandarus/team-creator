#!/usr/bin/env node
// The registration step after the setup: the add-project block with the board's number and the owner's steps, then the check of the service with the project's own token.
//   node setup/register/register.mjs [--target <project folder>]
// Exits as scripts/add-project/check.sh does: 0 registered, 1 not registered or a variable unset, 2 when the service does not answer.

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
import { stepsOf } from '../install/steps.mjs';
import { SetupError, setupState } from '../state.mjs';
import { ownerSteps, projectName, registrationBlock } from './block.mjs';
import { checkRegistration } from './health.mjs';

export const REGISTER = fileURLToPath(import.meta.url);
const OWN_ASK = 'The kit of this team asks the owner its own way: there is nothing to register in the autopilot service.';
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

/** Hands the owner the block and the steps of the project at `root`, on the board the setup made unless the kit keeps its board its own way or has none, checks its registration and answers the exit code of the check; a team in the chat, or on a kit that asks the owner its own way, has nothing to register. */
export async function register(root, { env = process.env, say = console.log } = {}) {
  const common = gitCommonDir(root);
  const spec = teamSpec(common);
  if (spec.owner.channel !== 'bot') {
    say(addProjectLines(spec)[0]);
    return 0;
  }
  const steps = stepsOf(spec);
  if (!steps.asks) {
    say(OWN_ASK);
    return 0;
  }
  const madeBoard = steps.board === 'default' || steps.board === 'mapped';
  const board = madeBoard ? setupState(common).state.board?.number : undefined;
  if (madeBoard && !board) throw new SetupError('The board does not exist yet: run the setup first, since the block names its number.');
  const name = projectName(spec);
  useConfig(configOf(spec).config);
  for (const line of [`Register ${name} in the autopilot service${board ? `, on board ${board}` : ''}:`, '', ...registrationBlock(spec, board), '', "The owner's steps:", ...ownerSteps(spec), '', checkHeading(spec)]) say(line);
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
    return await register(root);
  } catch (error) {
    if (!(error instanceof SetupError)) throw error;
    console.error(error.message);
    return 1;
  } finally {
    useConfig(null);
  }
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) process.exitCode = await main(process.argv.slice(2));
