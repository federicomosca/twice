import { tr } from './tr'

/** “1 Item”, “3 Items”: the two words are translated. */
export function plural(n: number, one: string, many: string): string {
  return `${n} ${tr(n === 1 ? one : many)}`
}
