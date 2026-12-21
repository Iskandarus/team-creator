// The lines a build, an edit and a setup stop with on a version of a kit, each naming the version and saying that nothing was written.

const versionOf = ({ source, tag }) => `the kit at ${tag} of ${source}`;

const listed = (head, items) => [head, ...items.map((item) => `- ${item}`)].join('\n');

/** The line of a version whose source or tag cannot be read. */
export const unreadStop = (named, reason) => `${versionOf(named)} cannot be read, and nothing was written: ${reason}`;

/** The line of a source whose newest version cannot be told. */
export const newestStop = (source, reason) => `the newest version of the kit ${source} cannot be read, and nothing was written: ${reason}`;

/** The line of a version that lacks what the fixed contract or a core capability needs. */
export const lacksStop = (named, lacks) => listed(`${versionOf(named)} is not fit to build a team, and nothing was written; it lacks:`, lacks);

/** The line of a version whose own description does not fit, `reason`, or names what the version does not hold, `missing`. */
export function ownDescriptionStop(named, { reason, missing }) {
  if (reason !== undefined) return `${versionOf(named)} cannot be read by its own description, and nothing was written: ${reason}`;
  return listed(`${versionOf(named)} is not as its own description says, and nothing was written; it does not hold:`, missing);
}

/** The line of a setup asked to install a version that lacks what the team on main is written for. */
export const notHeldStop = (named, missing) => listed(`${versionOf(named)} does not hold what the team on main is written for, and nothing was written; it does not hold:`, missing);
