/** The addresses of a Topic or Item for the team page, without what could open a door. */
import { linkHref } from '../linkHref'
import { scrubSecrets } from '../scrubSecrets'

/** Names of parameters such as `access_token`, `api-key` or `X-Amz-Signature`. */
const SECRET_NAME = /(token|key|secret|password|passwd|pwd|signature|^sig|^code)$/i
const HIDDEN = 'REDACTED'

function decoded(text: string): string {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}

const hasSecret = (text: string) => scrubSecrets(decoded(text)) !== decoded(text)

/** A query or a fragment: each of its parts stays, or loses its value. */
const cleanPart = (part: string) =>
  part.replace(/[^?&#;]+/g, (piece) => {
    const at = piece.indexOf('=')
    if (at < 0) return hasSecret(piece) ? HIDDEN : piece
    const [name, value] = [piece.slice(0, at), piece.slice(at + 1)]
    return SECRET_NAME.test(decoded(name)) || hasSecret(value) ? `${name}=${HIDDEN}` : piece
  })

/** Null when it is not a web address. */
export function shareableUrl(typed: string): string | null {
  const href = linkHref(typed)
  if (!URL.canParse(href)) return null
  const url = new URL(href)
  if (!/^https?:$/.test(url.protocol)) return null
  url.username = ''
  url.password = ''
  if (hasSecret(url.pathname)) url.pathname = HIDDEN
  url.search = cleanPart(url.search)
  url.hash = cleanPart(url.hash)
  return url.href
}
