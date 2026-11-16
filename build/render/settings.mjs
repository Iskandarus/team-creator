// The committed Claude Code settings of a team and its .mcp.json.

const READS = ['git status *', 'git diff *', 'git log *', 'git show *', 'git rev-parse *', 'git merge-base *', 'git branch --show-current', 'git fetch *', 'git add *', 'git commit *'];

const DENIES = [
  'Bash(gh pr merge*)',
  'Bash(git push * main)',
  'Bash(git push * main *)',
  'Bash(git push *:main)',
  'Bash(git push *--force)',
  'Bash(git push *--force *)',
  'Bash(git push -f*)',
  'Bash(git reset --hard*)',
  'Bash(git clean *)',
  'Bash(git stash*)',
  'Bash(git branch -D *)',
  'Bash(rm -rf *)',
];

const allowOf = (run) => `Bash(${run.slice(0, run.length > 1 ? 2 : 1).join(' ')} *)`;

export function settingsOf(config) {
  const checks = [config.checks.form, ...config.checks.always, ...config.checks.areas.flatMap((area) => area.checks), ...config.dependencies];
  const allow = [...READS.map((command) => `Bash(${command})`), 'Bash(node scripts/form/check-commit-messages.mjs *)', ...checks.map(({ run }) => allowOf(run))];
  return {
    includeCoAuthoredBy: false,
    attribution: { commit: '', pr: '', commitTrailers: false },
    permissions: { allow: [...new Set(allow)], deny: DENIES },
  };
}

export const mcpOf = (config) => ({
  mcpServers: {
    roadmap: {
      type: 'http',
      url: `\${${config.service.urlVariable}}/mcp`,
      headers: { Authorization: `Bearer \${${config.service.tokenVariable}}` },
    },
  },
});
