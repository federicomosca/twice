import { useEffect, useState } from 'react'
import { loadReleases, type Release } from '../lib/releases'

/** The release notes, newest first; empty until they are loaded. */
export function useReleases(): Release[] {
  const [releases, setReleases] = useState<Release[]>([])
  useEffect(() => {
    void loadReleases().then(setReleases)
  }, [])
  return releases
}
