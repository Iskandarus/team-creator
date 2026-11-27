// Loaded before the kit's form check by `--import`: reads of the one configuration file named in CREATOR_FORM_TARGET answer with the stand-in text of CREATOR_FORM_STAND_IN, so the file on disk stays as committed.

import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { basename, dirname, resolve } from 'node:path';

const target = resolve(process.env.CREATOR_FORM_TARGET);
const original = fs.readFileSync;
const standIn = original(process.env.CREATOR_FORM_STAND_IN);

const folderOf = (path) => {
  try {
    return fs.realpathSync.native(dirname(resolve(path)));
  } catch {
    return null;
  }
};

const targetFolder = folderOf(target);
const isTarget = (path) => typeof path === 'string' && basename(path) === basename(target) && folderOf(path) === targetFolder;
const encodingOf = (options) => (typeof options === 'string' ? options : options?.encoding);

fs.readFileSync = function readFileSync(path, options) {
  if (!isTarget(path)) return original.call(this, path, options);
  const encoding = encodingOf(options);
  return encoding ? standIn.toString(encoding) : Buffer.from(standIn);
};
syncBuiltinESMExports();
