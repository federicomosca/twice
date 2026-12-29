const split = (ms: number) => {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  return {
    h: Math.floor(seconds / 3600),
    m: Math.floor((seconds % 3600) / 60),
    s: seconds % 60,
  }
}
const twoDigits = (n: number) => String(n).padStart(2, '0')

/** Time tracked, in words: `2h 5m 09s`, `13m 05s`, `9s`, `2h`. */
export function formatTrackedDuration(ms: number): string {
  const { h, m, s } = split(ms)
  if (h > 0) return m === 0 && s === 0 ? `${h}h` : `${h}h ${m}m ${twoDigits(s)}s`
  return m > 0 ? `${m}m ${twoDigits(s)}s` : `${s}s`
}

/** A running timer: `1:05:09`, or `05:09` in the first hour. */
export function formatElapsed(ms: number): string {
  const { h, m, s } = split(ms)
  return `${h > 0 ? `${h}:` : ''}${twoDigits(m)}:${twoDigits(s)}`
}

/** The same, with the hours always there: `0:05:09`. */
export function formatElapsedLong(ms: number): string {
  const { h, m, s } = split(ms)
  return `${h}:${twoDigits(m)}:${twoDigits(s)}`
}

/** `9h`, `8h 30m` */
export function formatMinutes(minutes: number): string {
  const { h, m } = split(minutes * 60_000)
  return m ? `${h}h ${m}m` : `${h}h`
}
