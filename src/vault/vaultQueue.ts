/**
 * Files made again when a vault changes, such as its live copy: one at a time,
 * each a while after the change.
 */
export function vaultQueue(work: (vaultId: string) => Promise<void>) {
  /** One for each vault, so opening another does not lose it. */
  const timers = new Map<string, ReturnType<typeof setTimeout>>()
  let last: Promise<void> = Promise.resolve()

  /** Do this too, when what is already there is finished. */
  function add(task: () => Promise<void>): Promise<void> {
    last = last.then(task)
    return last
  }
  function cancel(vaultId: string): void {
    clearTimeout(timers.get(vaultId))
    timers.delete(vaultId)
  }
  function now(vaultId: string): Promise<void> {
    cancel(vaultId)
    return add(() => work(vaultId))
  }
  return {
    add,
    cancel,
    now,
    /** The first change starts the wait, so steady typing cannot put it off. */
    later(vaultId: string, ms: number): void {
      if (!timers.has(vaultId)) timers.set(vaultId, setTimeout(() => void now(vaultId), ms))
    },
    isWaiting: (vaultId: string) => timers.has(vaultId),
  }
}
