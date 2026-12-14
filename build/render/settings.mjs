// The committed Claude Code settings of a team.

import { FORM_CHECK } from './config.mjs';
import { entryOf } from './permissions/check-entry.mjs';
import { DENIED } from './permissions/denied.mjs';

const COMMIT_CHECK = { run: ['node', 'scripts/form/check-commit-messages.mjs'] };

const READS = ['git status *', 'git diff *', 'git log *', 'git show *', 'git rev-parse *', 'git merge-base *', 'git branch --show-current', 'git fetch *', 'git add *', 'git commit *'];

const allowOf = (checks) => checks.map(({ run }) => entryOf(run)).filter((entry) => entry !== null);

/** The entries for the commands of the kit: the default kit's two checks with any argument, a form check of another kit as the exact line. */
function kitEntries({ own, inProject, formChecks }) {
  const defaults = inProject ? [...(own.commits ? [COMMIT_CHECK] : []), ...(own.form ? [FORM_CHECK] : [])] : [];
  return [...allowOf(defaults), ...formChecks.map((run) => `Bash(${run})`)];
}

/** The settings for the project's checks in `config` and the `kit` of its team, one `kitOf` gives. */
export function settingsOf(config, kit) {
  const checks = [...config.checks.always, ...config.checks.areas.flatMap((area) => area.checks), ...config.dependencies];
  const allow = [...READS.map((command) => `Bash(${command})`), ...kitEntries(kit), ...allowOf(checks)];
  return {
    includeCoAuthoredBy: false,
    attribution: { commit: '', pr: '', commitTrailers: false },
    permissions: { allow: [...new Set(allow)], deny: DENIED },
  };
}
