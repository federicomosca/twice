/** How hard a password is to guess, for whoever has a copy of the vault. */

export type PasswordLevel = 'weak' | 'fair' | 'strong'

const FAIR_BITS = 45
const STRONG_BITS = 65

/** What each piece adds, in bits: a run of letters counts as words, not as random letters. */
function bitsOf(piece: string): number {
  if (/^\d/.test(piece)) return piece.length * 3.3
  if (!/^\p{L}/u.test(piece)) return piece.length * 5
  return Math.min(piece.length * 4.7, 17 + Math.max(0, piece.length - 7) * 2.4)
}

/** Without what follows from the character before: “aaaa”, “1234”, “dcba”. */
const withoutRuns = (text: string) =>
  [...text]
    .filter((char, i, all) => i === 0 || Math.abs(char.codePointAt(0)! - all[i - 1].codePointAt(0)!) > 1)
    .join('')

/** `score` goes from 0 to 1. */
export function passwordStrength(password: string): { level: PasswordLevel; score: number } {
  const pieces = withoutRuns(password.toLowerCase()).match(/\p{L}+|\d+|[^\p{L}\d]+/gu) ?? []
  // The same piece again adds nothing.
  const bits = [...new Set(pieces)].reduce((sum, piece) => sum + bitsOf(piece), 0)
  const level = bits < FAIR_BITS ? 'weak' : bits < STRONG_BITS ? 'fair' : 'strong'
  return { level, score: Math.min(1, bits / STRONG_BITS) }
}
