// A loop kit with a configuration of its own, the profile that maps four of its keys to the owner's answers, and the loop spec on it.

import { git, tempFolder } from '../../support.mjs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { KitTree } from '../../setup/kit-check/tree.mjs';
import { NO_COMMIT, loopOf, loopSpec } from '../described-kit/support.mjs';
import { noSuchSource } from '../../setup/kit-profile/support.mjs';

export const MAPPING = [
  { key: 'name', answer: 'project.name' },
  { key: 'limits.lines', answer: 'form.maxFileLines' },
  { key: 'verify.commands', answer: 'checks' },
  { key: 'tracker.board', answer: 'board.number' },
];

export const CHECKS = ['gofmt -l .', 'go vet ./...', 'go test ./...'];

export const KIT_TOML = '# The loop reads this file at every start.\nname = "my project"  # yours\nmodel = "opus"\n\n[limits]\nlines = 200\nfiles = 20\n';

/** A kit with loop.sh, tasks.md and `files` (path to text) in its one commit, served from a bare that lets a commit be fetched. */
export function configKit(files = {}) {
  const folder = tempFolder('kit-config-');
  const work = join(folder, 'work');
  const bare = join(folder, 'kit.git');
  git(['init', '-q', '-b', 'main', work], folder);
  const tree = new KitTree(work, folder);
  tree.writeAll(new Map([['loop.sh', '#!/bin/sh\n# runs until the stop word\n'], ['tasks.md', '- [ ] one\n'], ...Object.entries(files)]));
  const commit = tree.commit();
  git(['clone', '-q', '--bare', '--no-local', pathToFileURL(work).href, bare], folder);
  git(['config', 'uploadpack.allowAnySHA1InWant', 'true'], bare);
  return { bare, url: pathToFileURL(bare).href, commit };
}

/** A kit that is not there, for what is decided before anything is fetched. */
export const noKit = () => ({ url: noSuchSource(), commit: NO_COMMIT });

/** The `config` of a profile whose file is `loop/config.toml` with the mapping, `file` over its fields. */
export const configOf = (file = {}) => ({ files: ['templates/config.toml'], file: { path: 'loop/config.toml', format: 'toml', values: MAPPING, ...file } });

/** The loop profile of `kit` with the `config` of `configOf(file)`, copying the file that proves it beside the loop. */
export const configProfile = (kit, file) => loopOf(kit, { install: { way: 'copy', files: ['loop.sh', 'tasks.md', 'templates/config.toml'] }, capabilities: { config: configOf(file) } });

/** The loop spec on `kit` with that profile, and the board number `number` when given. */
export function configSpec(kit, file, number) {
  const spec = loopSpec({ source: kit.url, commit: kit.commit, profile: configProfile(kit, file) });
  return number === undefined ? spec : { ...spec, project: { ...spec.project, board: { ...spec.project.board, number } } };
}
