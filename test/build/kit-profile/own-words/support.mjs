// The profiles of two kits that are not the default one: a loop with the core alone, and one that has every capability under names of its own.

import { validProfile } from '../../../../setup/kit-check/profile/format.mjs';
import { loopProfile } from '../../../setup/kit-profile/support.mjs';

const KIT = { url: 'https://example.com/kit.git', commit: 'a'.repeat(40) };

const command = (run, words) => ({ commands: [{ run, held: 'kit' }], ...(words ? { words } : {}) });
const file = (path) => ({ files: [path] });

/** The loop's profile with `changes` over its capabilities. */
export const profileOf = (changes) => {
  const loop = loopProfile(KIT, { beyond: undefined });
  return validProfile({ ...loop, capabilities: { ...loop.capabilities, ...changes } });
};

/** The loop's profile, with `words` in place of the words of its `tasks`. */
export const loopWith = (words) => profileOf(words ? { tasks: { files: ['tasks.md'], words } } : {});

export const loop = () => loopWith();

/** The loop's profile without any words. */
export const loopWithoutWords = () => profileOf({ tasks: { files: ['tasks.md'] } });

/** The loop's profile with its roadmap in the file at `path`. */
export const loopWithRoadmap = (path = 'tickets/ORDER.md') => profileOf({ roadmap: file(path) });

export const EVERY_PART = {
  start: command('/work'),
  tasks: command('./kit next', { done: 'shipped' }),
  worktrees: command('./kit tree <task>'),
  board: command('./kit board', { todo: 'planned', progress: 'doing', done: 'shipped' }),
  roadmap: file('tickets/ORDER.md'),
  ownerQuestions: command('./kit ask "<question>"'),
  testers: command('./kit audit <task>'),
  review: command('./kit review <task>'),
  journal: command('./kit log'),
  formCheck: command('./kit verify'),
  commitHooks: file('kit-hooks/'),
  config: file('kit.toml'),
  cloudChecks: command('./kit remote <task>'),
  longRuns: command('./kit loop'),
  update: command('./kit upgrade'),
};

/** The profile of the kit with every capability under other names, with `changes` over its capabilities. */
export const otherKit = (changes = {}) => profileOf({ ...EVERY_PART, ...changes });

/** The last numbered step of `text`. */
export const lastStep = (text) => text.split('\n').filter((line) => /^\d+\. /.test(line)).at(-1);
