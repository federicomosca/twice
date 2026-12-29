/** The address to open for what the user typed: `example.com` becomes `https://example.com`. */
export function linkHref(raw: string): string {
  const typed = raw.trim()
  if (!typed) return ''
  return /^[a-z][a-z0-9+.-]*:/i.test(typed) ? typed : `https://${typed}`
}
