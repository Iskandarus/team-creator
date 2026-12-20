// The kit a team spec describes by a profile, checked against that profile before the setup writes anything: by its manifest from a local snapshot of the checked commit, by its copied files from a commit a branch or a tag of its source holds, or by its own installer at the checked tag.

import { inspectProfile } from '../kit-check/describe.mjs';
import { describedStop } from '../kit-check/named.mjs';
import { checkTag } from '../kit-tag.mjs';
import { SetupError } from '../state.mjs';
import { LACKS } from '../kit-check/profile/capabilities.mjs';
import { copiedFiles, modesAt } from './copy.mjs';

/** The commit the static check of `profile` read with the files of the kit there; a kit that is not as its profile describes it stops with the build's line. */
function checkedKit(profile) {
  const { answer, files } = inspectProfile(profile);
  if (!answer.ok) throw new SetupError(describedStop(answer));
  return { commit: answer.commit, files };
}

const checkedProfile = (profile) => checkedKit(profile).commit;

/** The copied kit of `kit` as `{commit, files}`: a commit pin is first looked for on the branches and the tags of its source, a tag pin first checked. */
function copiedKit(kit, recorded) {
  const pinned = recorded ?? kit.profile.pin.commit;
  if (pinned === undefined) {
    const commit = checkedProfile(kit.profile);
    return { commit, files: copiedFiles(kit, commit) };
  }
  const files = copiedFiles(kit, pinned);
  if (recorded === undefined) checkedProfile(kit.profile);
  return { commit: pinned, files };
}

/** The files of the project the commands of `profile` run by their path: the first word of each run that names a path, `./` dropped. */
const ranFiles = ({ capabilities, beyond }) => [...Object.values(capabilities).filter((capability) => capability !== LACKS).flatMap(({ commands }) => commands), ...beyond]
  .map(({ run }) => run.trim().split(/\s+/)[0].replace(/^["']|["']$/g, ''))
  .filter((word) => word.includes('/'))
  .map((word) => word.replace(/^(\.\/)+/, ''));

/** The kit of `kit` its own installer installs at the commit its check read, or at `recorded`: with the files the commands of its profile run, and `modes()`, whether each file of the kit's tree runs, read from the check's files, else fetched once, when asked for. */
function commandKit({ source, ref, profile }, recorded) {
  const { commit, files } = recorded === undefined ? checkedKit(profile) : { commit: recorded };
  let read = files && new Map([...files].map(([path, { runs }]) => [path, runs]));
  const modes = () => (read ??= modesAt(source, commit));
  return { source, tag: ref, way: 'command', commit, run: profile.install.run, state: profile.state, modes, runs: ranFiles(profile), remove: () => {} };
}

/** The described kit `kit` of a spec to install, as `kitToInstall` answers it; `recorded` is the commit of a kit the record holds and installs again, which is not checked afresh. */
export function describedKit(kit, config, recorded) {
  const { source, ref, profile } = kit;
  if (profile.install.way === 'copy') return { source, tag: ref ?? null, way: 'copy', ...copiedKit(kit, recorded), remove: () => {} };
  if (profile.install.way === 'command') return commandKit(kit, recorded);
  return { source, tag: ref, way: 'manifest', ...checkTag(source, ref, config, recorded ?? checkedProfile(profile)) };
}
