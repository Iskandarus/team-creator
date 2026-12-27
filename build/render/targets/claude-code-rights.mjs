// What Claude Code holds of the rights of an agent through its tools and the settings of a team, and the words of a proposal for what it does not (docs/build/team-settings.md).

import { codes, spoken } from '../context.mjs';
import { codeSpan } from '../permissions/left-out.mjs';

const isServer = (tool) => tool.startsWith('mcp__');
const reachesBeyondFiles = ({ tools }) => tools.some((tool) => tool === 'Bash' || isServer(tool));

function answers(agent) {
  const held = reachesBeyondFiles(agent) ? 'partly' : 'enforced';
  return { write: 'stated', change: held, run: held, merge: held, 'push-main': held, 'force-push': held, 'read-secret': 'none' };
}

const named = (agents) => spoken(codes(agents.map(({ name }) => name)));

function writeLine(agents) {
  const authors = agents.filter(({ name }) => name !== 'fixer');
  if (authors.length === 0) return '- Where an agent writes: only the instructions keep `fixer` to the files it is given. The settings do not stop it from changing another file.';
  return `- Where an agent writes: only the instructions keep ${named(authors)} to ${authors.length === 1 ? 'its' : 'their'} own folders and \`fixer\` to the files it is given. The settings stop none of them from changing another file.`;
}

function changeLine(agents) {
  const servers = [...new Set(agents.flatMap(({ tools }) => tools.filter(isServer)))];
  const way = servers.length === 0 ? 'a command they run' : `a command they run, or a tool of ${spoken(codes(servers), 'or')},`;
  return `- Changing nothing: ${named(agents)} have no tool that edits files, but ${way} can still change something.`;
}

const MERGE = '- Merging, pushing to `main` and forcing a push: the settings refuse the usual commands, but another spelling or a script gets round them. Protecting `main` on GitHub is the stronger guard.';
const COMMANDS = '- Commands: the settings hold one list for the whole team, not one for each role.';
const NETWORK = '- Network: nothing limits which addresses an agent reaches, neither the settings nor the instructions.';
const keptMerge = (settings) => `- Merging, pushing to \`main\` and forcing a push: the project keeps its own \`${settings}\`, so only the instructions hold these unless that file refuses them.`;
const secretLine = (files) => `- Files with secrets (${spoken(files.map(codeSpan))}): nothing keeps an agent from reading them. The instructions only say never to print a secret.`;

/** The rights of a team whose settings are the file `settings`. */
export const rightsIn = (settings) => ({
  must: [],
  answers,
  section({ agents, kept }) {
    const unheld = (right) => agents.filter((agent) => ![undefined, 'enforced'].includes(agent.answers[right]));
    const keepsSettings = kept.includes(settings);
    const [secret] = unheld('read-secret');
    return {
      title: 'The rights the settings do not fully hold',
      lines: [
        writeLine(unheld('write')),
        changeLine(unheld('change')),
        keepsSettings ? keptMerge(settings) : MERGE,
        ...(keepsSettings ? [] : [COMMANDS]),
        NETWORK,
        ...(secret === undefined ? [] : [secretLine(secret.rights['read-secret'].files)]),
      ],
    };
  },
});
