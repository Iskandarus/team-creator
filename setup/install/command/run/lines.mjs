// The lines of a stream of text as they come: each whole line handed on at once, a piece with no line end held until its end comes, and the last line that is not blank kept.

/** A piece longer than this with no line end is handed on as a line of its own, so no output is held without bound. */
const LONGEST_PIECE = 1 << 20;
const LONGEST_LAST = 300;
const CUT = '...';

/** `line` as it stands, or cut to its first characters and `...` past the longest a reason holds. */
const cut = (line) => (line.length > LONGEST_LAST ? `${line.slice(0, LONGEST_LAST - CUT.length)}${CUT}` : line);

/** The lines of the text given to `push`, each one not empty handed to `say`; `end()` hands on what is left, `last()` answers the last line that is not blank, trimmed and cut to 300 characters, or 'no reason given'. */
export function lineStream(say) {
  let piece = '';
  let last = '';
  const hand = (line) => {
    if (line === '') return;
    say(line);
    if (line.trim() !== '') last = cut(line.trim());
  };
  return {
    push(text) {
      const parts = `${piece}${text}`.split(/\r?\n/);
      piece = parts.pop();
      for (const line of parts) hand(line);
      if (piece.length > LONGEST_PIECE) {
        hand(piece);
        piece = '';
      }
    },
    end() {
      hand(piece.replace(/\r$/, ''));
      piece = '';
    },
    last: () => last || 'no reason given',
  };
}
