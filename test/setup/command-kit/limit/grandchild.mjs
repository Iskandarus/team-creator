// The grandchild of the stand-in installer: notes its pid, appends to grand.log in the folder it runs in every 100 ms unless it is a `holder`, which only holds the installer's output, ignores SIGTERM when KIT_INSTALL_GRANDCHILD is `stubborn`, and ends by itself after 300 s.

import { appendFileSync } from 'node:fs';

if (process.env.KIT_INSTALL_GRANDCHILD === 'stubborn') process.on('SIGTERM', () => {});
appendFileSync(process.env.KIT_INSTALL_PIDS, `${JSON.stringify({ grandchild: process.pid })}\n`);
if (process.env.KIT_INSTALL_GRANDCHILD !== 'holder') setInterval(() => appendFileSync('grand.log', '.\n'), 100);
setTimeout(() => process.exit(0), 300000);
