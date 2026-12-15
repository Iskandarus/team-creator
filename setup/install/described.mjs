// The kit a team spec describes by a profile, checked against that profile before the setup writes anything: by its manifest from a local snapshot of the checked commit, by its copied files from a commit a branch or a tag of its source holds, or by its own installer at the checked tag.

import { inspectProfile } from '../kit-check/describe.mjs';
import { describedStop } from '../kit-check/named.mjs';
import { checkTag } from '../kit-tag.mjs';
import { SetupError } from '../state.mjs';
import { copiedFiles } from './copy.mjs';

/** The commit the static check of `profile` read; a kit that is not as its profile describes it stops with the build's line. */
function checkedProfile(profile) {
  const { answer } = inspectProfile(profile);
  if (!answer.ok) throw new SetupError(describedStop(answer));
  return answer.commit;
}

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

/** The described kit `kit` of a spec to install, as `kitToInstall` answers it; `recorded` is the commit of a kit the record holds and installs again, which is not checked afresh. */
export function describedKit(kit, config, recorded) {
  const { source, ref, profile } = kit;
  if (profile.install.way === 'copy') return { source, tag: ref ?? null, way: 'copy', ...copiedKit(kit, recorded), remove: () => {} };
  if (profile.install.way === 'command') return { source, tag: ref, way: 'command', commit: recorded ?? checkedProfile(profile), run: profile.install.run, state: profile.state, remove: () => {} };
  return { source, tag: ref, way: 'manifest', ...checkTag(source, ref, config, recorded ?? checkedProfile(profile)) };
}
