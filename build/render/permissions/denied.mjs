// What no agent of a built team may run from Bash, the PowerShell tool or a GitHub MCP server, the same for every kit; what they stop and cannot stop is in docs/build/team-settings.md.

const PATTERNS = [
  'gh pr merge*',
  'git push * main',
  'git push * main *',
  'git push *:main',
  'git push *--force',
  'git push *--force *',
  'git push -f*',
  'git reset --hard*',
  'git clean *',
  'git stash*',
  'git branch -D *',
  'rm -rf *',
  'git push *:main *',
  'git push *heads/main',
  'git push *heads/main *',
  'git push* -f*',
  'git push* -uf*',
  'git push * +*',
  'git push* --m*',
  'git push* --al*',
  'git push* --b*',
  'git -* push * main',
  'git -* push * main *',
  'git -* push *:main',
  'git -* push *:main *',
  'git -* push *heads/main',
  'git -* push *heads/main *',
  'git -* push *--force',
  'git -* push *--force *',
  'git -* push* -f*',
  'git -* push* -uf*',
  'git -* push * +*',
  'git -* push* --m*',
  'git -* push* --al*',
  'git -* push* --b*',
  'gh pr -* merge*',
  'gh -* pr merge*',
  'gh api */pulls/*/merge*',
  'gh api *mergePullRequest*',
  'gh api *enablePullRequestAutoMerge*',
  'gh api *enqueuePullRequest*',
];

/** The cmdlet that removes a folder in PowerShell, and its aliases. */
const REMOVERS = ['Remove-Item', 'rm', 'ri', 'del', 'erase', 'rd', 'rmdir'];

const MERGE_TOOLS = ['mcp__github__merge_pull_request', 'mcp__*__merge_pull_request'];

const rulesOf = (tool, patterns) => patterns.map((pattern) => `${tool}(${pattern})`);

export const DENIED = [
  ...rulesOf('Bash', PATTERNS),
  ...rulesOf('PowerShell', [...PATTERNS, ...REMOVERS.flatMap((name) => [`${name}* -r* -fo*`, `${name}* -fo* -r*`])]),
  ...MERGE_TOOLS,
];
