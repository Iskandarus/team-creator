// The tree of a fake kit changed in a repository's index and committed with git's plumbing, with no checkout, since adding the kit's hundreds of files takes seconds a run.

import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const NO_OBJECT = '0'.repeat(40);
const identity = ['-c', 'user.name=t', '-c', 'user.email=t@t'];

export class KitTree {
  constructor(repo, scratch) {
    this.repo = repo;
    this.scratch = scratch;
    this.written = 0;
  }

  git(args, input) {
    return execFileSync('git', args, { cwd: this.repo, input, encoding: 'utf8', maxBuffer: 1 << 28 });
  }

  /** The index entries under `prefix` as `{mode, object, path}`. */
  entries(prefix = '') {
    return this.git(['ls-files', '-s', '-z', '--', ...(prefix ? [prefix] : [])]).split('\0').filter(Boolean).map((line) => {
      const [meta, path] = line.split('\t');
      const [mode, object] = meta.split(' ');
      return { mode, object, path };
    });
  }

  paths(prefix) {
    return this.entries(prefix).map((entry) => entry.path);
  }

  /** The texts of `paths`, read from the index in one call. */
  readAll(paths) {
    const out = execFileSync('git', ['cat-file', '--batch'], { cwd: this.repo, input: paths.map((path) => `:${path}`).join('\n') + '\n', maxBuffer: 1 << 28 });
    const texts = new Map();
    let at = 0;
    for (const path of paths) {
      const end = out.indexOf(0x0a, at);
      const size = Number(String(out.subarray(at, end)).split(' ')[2]);
      texts.set(path, String(out.subarray(end + 1, end + 1 + size)));
      at = end + 1 + size + 1;
    }
    return texts;
  }

  read(path) {
    return this.readAll([path]).get(path);
  }

  /** Puts every text of `files` (a map of path to text) into the index as a regular file. */
  writeAll(files) {
    const folder = join(this.scratch, `blobs-${(this.written += 1)}`);
    mkdirSync(folder, { recursive: true });
    const paths = [...files.keys()];
    const blobs = paths.map((path, index) => {
      const blob = join(folder, String(index));
      writeFileSync(blob, files.get(path));
      return blob;
    });
    const objects = this.git(['hash-object', '-w', '--no-filters', '--stdin-paths'], blobs.join('\n') + '\n').trim().split('\n');
    this.indexInfo(paths.map((path, index) => `100644 ${objects[index]}\t${path}`));
  }

  write(path, text) {
    this.writeAll(new Map([[path, text]]));
  }

  edit(path, change) {
    this.write(path, change(this.read(path)));
  }

  editManifest(change) {
    this.edit('autopilot-kit.json', (text) => `${JSON.stringify(change(JSON.parse(text)))}\n`);
  }

  remove(prefix) {
    this.indexInfo(this.paths(prefix).map((path) => `0 ${NO_OBJECT}\t${path}`));
  }

  /** Moves every entry under the folder `from` (ending in /) to the folder `to` ('' for the top). */
  move(from, to) {
    const moved = this.entries(from);
    this.indexInfo([...moved.map(({ path }) => `0 ${NO_OBJECT}\t${path}`), ...moved.map(({ mode, object, path }) => `${mode} ${object}\t${to}${path.slice(from.length)}`)]);
  }

  symlink(path, target) {
    const object = this.git(['hash-object', '-w', '--no-filters', '--stdin'], target).trim();
    this.indexInfo([`120000 ${object}\t${path}`]);
  }

  indexInfo(lines) {
    if (lines.length > 0) this.git(['update-index', '--index-info'], lines.join('\n') + '\n');
  }

  /** Commits the index as the only commit of the branch main. */
  commit() {
    const tree = this.git(['write-tree']).trim();
    const commit = this.git([...identity, 'commit-tree', tree, '-m', 'kit']).trim();
    this.git(['update-ref', 'refs/heads/main', commit]);
    return commit;
  }
}
