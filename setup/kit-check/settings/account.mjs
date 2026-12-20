// Whether an entry of this computer's accounts file is whole, told by the kit's own reader of it and never with a value of the file.

import { ConfigError } from '../../../.kit/kit/scripts/autopilot/config/load.mjs';
import { wholeSection } from '../../../.kit/kit/scripts/autopilot/checks/remote/account/entry.mjs';
import { remoteSection } from '../../../.kit/kit/scripts/autopilot/checks/remote/section.mjs';

const ANY_IMAGE = 'autopilot/any:1';

/** The state of the entry `name` as `{name, ok}`, with the kit's `reason` when it is not whole; a name that is not of its form is refused and not repeated. */
export function accountAnswer(name) {
  try {
    const { reason } = wholeSection(remoteSection({ account: name, image: ANY_IMAGE }));
    return reason === undefined ? { name, ok: true } : { name, ok: false, reason };
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    return { ok: false, reason: error.message };
  }
}
