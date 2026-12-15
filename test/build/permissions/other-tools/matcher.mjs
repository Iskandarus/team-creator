// How Claude Code matches a rule of an MCP tool, as https://code.claude.com/docs/en/permissions says it: the whole name, each `*` any text.

const literal = (text) => text.replace(/[.+?^${}()|[\]\\]/g, '\\$&');

/** The entries of `deny` that match the whole `name` of a tool. */
export const denyingTool = (deny, name) => deny.filter((entry) => new RegExp(`^${entry.split('*').map(literal).join('.*')}$`, 's').test(name));
