import { useSyncExternalStore } from 'react'
import { getLiveCopyStatus, subscribeLiveCopy } from '../vault/liveCopy'

/** How the live backup is going; the component shows again when it changes. */
export const useLiveCopyStatus = () => useSyncExternalStore(subscribeLiveCopy, getLiveCopyStatus)
