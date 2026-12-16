# Fastest Log Secret Redactor: Mask PII & Keys

`main.ts` (run as `node main.ts`, Node.js standard library only) reads the
single `<id>.in` file from `$MAKEFUN_INPUT_DIR` (fallback `/input`) and
writes `<id>.out` to `$MAKEFUN_OUTPUT_DIR` (fallback `/output`).

It replaces, in order: API keys `(sk|pk|mfk)_[A-Za-z0-9_-]{12,}` with
`[KEY]`, email addresses with `[EMAIL]`, and 16-digit card sequences
(four groups of four digits, gaps empty, `-` or space, word boundaries on
both sides) with `[CARD]`. Every other byte is preserved exactly.

The input bytes are decoded as latin1 (one byte per code unit) so
re-encoding reproduces the input byte for byte; since the patterns only
name ASCII characters and every non-ASCII byte is a non-word character,
matches are identical to running them on the UTF-8 text, while avoiding
UTF-8 decode/encode cost. Keys and cards use native regex `replace`.
The email pass instead scans for `@` with `indexOf` and checks each
candidate's local/domain runs directly, reproducing the email regex's
leftmost, greediest match without its backtracking at every word
character (the dominant cost of the plain three-replace version).

License: MIT (see LICENSE).
