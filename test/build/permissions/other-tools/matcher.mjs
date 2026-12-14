// How Claude Code matches a rule of the PowerShell tool and one of an MCP tool, as https://code.claude.com/docs/en/permissions says it; an alias is read as it is typed.

import { fits, wild } from '../matcher.mjs';

const PIECE = /'[^']*'|"(?:`.|[^`"])*"|`.|&&|\|\||./gs;
const SEPARATORS = ['&&', '||', '|', ';', '\n'];

/** The commands of `line`, its parts between the separators outside quotes. */
export function powerShellPartsOf(line) {
  const parts = [''];
  for (const [piece] of line.matchAll(PIECE)) {
    if (SEPARATORS.includes(piece)) parts.push('');
    else parts[parts.length - 1] += piece;
  }
  return parts.map((part) => part.trim()).filter(Boolean);
}

/** Whether `entry` is a PowerShell rule that matches the whole of `command`, one part of a line, in any case. */
export function matchesPowerShell(entry, command) {
  const rule = /^PowerShell\((.*)\)$/s.exec(entry);
  return rule !== null && fits(rule[1], command, 'si');
}

/** The entries of `deny` that stop `line` in the PowerShell tool. */
export const denyingPowerShell = (deny, line) => deny.filter((entry) => powerShellPartsOf(line).some((part) => matchesPowerShell(entry, part)));

/** The entries of `deny` that match the whole `name` of a tool. */
export const denyingTool = (deny, name) => deny.filter((entry) => new RegExp(`^${wild(entry)}$`).test(name));
