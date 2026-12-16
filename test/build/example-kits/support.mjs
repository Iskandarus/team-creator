// The example profiles of specs/kits/ pointed at their fixtures, the spec of a team on each, the build run on them and the files of the branch it leaves.

import { CLONE, git, runBuild } from '../../support.mjs';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { LACKS } from '../../../setup/kit-check/profile/capabilities.mjs';
import { namedKitEnvironment } from '../../setup/kit-check/named-kit.mjs';
import { setupEnvironment } from '../../setup/support.mjs';
import { RAW_VARIANTS } from '../kit-profile/support.mjs';

export const EXAMPLES = ['spec-kit', 'bmad-method', 'ccpm'];
export const BRANCH = 'creator/build-team';
export const TEAM_RECORD = '.claude/autopilot-team.lock.json';

/** The example profile `name` as specs/kits/ keeps it. */
export const storedProfile = (name) => JSON.parse(readFileSync(join(CLONE, 'specs', 'kits', `${name}.json`), 'utf8'));

/** The example profile `name` with its source the fixture `kit`'s, and for one pinned by a commit that `commit`, by default the fixture's. */
export function exampleProfile(name, kit, commit = kit.commit) {
  const profile = storedProfile(name);
  return { ...profile, source: kit.url, pin: profile.pin.commit === undefined ? profile.pin : { commit } };
}

/** The full spec of the profile tests with the strict form and the questions on `channel`, no service, and no worktrees unless the kit of `profile` has them, on that kit. */
export function exampleSpec(profile, channel = 'chat') {
  const { service, worktrees, ...spec } = RAW_VARIANTS.bot;
  const { source, pin } = profile;
  const kit = pin.tag === undefined ? { source, commit: pin.commit, profile } : { source, ref: pin.tag, profile };
  return { ...spec, ...(profile.capabilities.worktrees === LACKS ? {} : { worktrees }), owner: { ...spec.owner, channel }, kit };
}

/** The build of `spec` on `repo` with the stand-in gh, only file transport and an own empty TEMP, the sources of `away` sent to one that does not exist. */
export function buildAway(repo, spec, away = []) {
  const fake = setupEnvironment();
  const { env, temp } = namedKitEnvironment(fake.env, { also: away });
  const { status, stdout, stderr } = runBuild(spec, repo, env);
  return { status, stdout, stderr, left: readdirSync(temp) };
}

/** Every file of `branch` of `repo` by its path, but the creator's record, which keeps the owner's answers as they were given. */
export function branchFiles(repo, branch = BRANCH) {
  const paths = git(['ls-tree', '-r', '--name-only', branch], repo).split('\n').filter((path) => path !== TEAM_RECORD);
  return new Map(paths.map((path) => [path, git(['show', `${branch}:${path}`], repo)]));
}

/** The first line of the section `### The kit` of the description `body`, after the blank line under its heading. */
export function kitLineOf(body) {
  const lines = body.split('\n');
  return lines.slice(lines.indexOf('### The kit') + 1).find((line) => line !== '');
}

/** Every command a profile names and the path of every item it names, its install's and its parts' beyond included. */
export function namedByProfile({ install, capabilities, beyond = [] }) {
  const held = Object.values(capabilities).filter((capability) => capability !== LACKS);
  const commands = [...held.flatMap(({ commands = [] }) => commands), ...beyond];
  const items = [...(install.files ?? []), ...held.flatMap(({ files = [] }) => files), ...commands.map((command) => command.held)];
  return [...new Set([...commands.map(({ run }) => run), ...items.map((item) => item.split(': ')[0])])];
}
