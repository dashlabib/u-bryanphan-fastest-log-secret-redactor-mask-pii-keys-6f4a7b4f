// Fastest log secret redactor.
//
// Two ideas make this much faster than three regex replaces on the
// UTF-8 text:
//
// 1. Work on the raw bytes decoded as latin1: every input byte maps to
//    exactly one code unit, and re-encoding as latin1 reproduces the
//    original bytes bit for bit. All three patterns only name ASCII
//    characters, and every non-ASCII byte is a non-word character just
//    as it is in the decoded UTF-8 text, so matches (including the
//    card pattern's \b) are identical -- with no UTF-8 decode/encode
//    cost and no risk of splitting a multi-byte character.
//
// 2. The email pattern is the expensive one as a regex: its leading
//    character class makes the engine try (and backtrack) at almost
//    every word character, hunting for an '@'. Instead, scan for '@'
//    directly with indexOf (native search) and check each candidate:
//    the local part is the maximal run of local-part characters ending
//    at the '@' (a match using this '@' can start no earlier, and any
//    match using a later '@' starts after this one, so '@' order is
//    match order), and the domain is the maximal run of domain
//    characters after it, in which the regex's greedy backtracking
//    picks the rightmost dot that is followed by at least two letters,
//    ending after the full letter run. That is exactly the regex's
//    leftmost, greediest match, found by touching only the characters
//    around each '@'.
//
// Keys and cards stay as native regex replaces, which beat a
// hand-written scanner for those patterns. Passes run in the brief's
// order, each on the previous pass's output.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const LOCAL = new Uint8Array(128);
const DOMAIN = new Uint8Array(128);
for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789._%+-') {
  LOCAL[ch.charCodeAt(0)] = 1;
}
for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.-') {
  DOMAIN[ch.charCodeAt(0)] = 1;
}

function isLetter(code) {
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

function redactEmails(text) {
  let at = text.indexOf('@');
  if (at < 0) return text;
  const n = text.length;
  const parts = [];
  let last = 0; // copy-from point; also where matching resumes
  while (at >= 0) {
    // Local part: maximal run of local characters ending at the '@',
    // not reaching back into the previous match.
    let start = at;
    while (start > last) {
      const code = text.charCodeAt(start - 1);
      if (code > 127 || !LOCAL[code]) break;
      start--;
    }
    if (start < at) {
      // Domain: maximal run of domain characters after the '@'.
      const domainStart = at + 1;
      let domainEnd = domainStart;
      while (domainEnd < n) {
        const code = text.charCodeAt(domainEnd);
        if (code > 127 || !DOMAIN[code]) break;
        domainEnd++;
      }
      // Rightmost dot (with at least one domain character before it)
      // followed by at least two letters: the regex's greedy choice.
      let dot = -1;
      for (let i = domainEnd - 1; i > domainStart; i--) {
        if (text.charCodeAt(i) === 46 &&
            isLetter(text.charCodeAt(i + 1)) &&
            isLetter(text.charCodeAt(i + 2))) {
          dot = i;
          break;
        }
      }
      if (dot > 0) {
        let end = dot + 3;
        while (end < n && isLetter(text.charCodeAt(end))) end++;
        parts.push(text.slice(last, start), '[EMAIL]');
        last = end;
        at = text.indexOf('@', end);
        continue;
      }
    }
    at = text.indexOf('@', at + 1);
  }
  if (parts.length === 0) return text;
  parts.push(text.slice(last));
  return parts.join('');
}

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

let name = '';
for (const entry of readdirSync(inDir)) {
  if (entry.endsWith('.in')) { name = entry; break; }
}

const keyed = readFileSync(inDir + '/' + name, 'latin1')
  .replace(/(?:sk|pk|mfk)_[A-Za-z0-9_-]{12,}/g, '[KEY]');
const emailed = redactEmails(keyed);
const done = emailed.replace(
  /\b[0-9]{4}[- ]?[0-9]{4}[- ]?[0-9]{4}[- ]?[0-9]{4}\b/g, '[CARD]');

writeFileSync(outDir + '/' + name.slice(0, -3) + '.out', done, 'latin1');
