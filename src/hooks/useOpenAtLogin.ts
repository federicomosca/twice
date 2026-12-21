import { useCallback } from 'react'
import { syncDesktopOpenAtLogin } from '../lib/openAtLogin'
import { openAtLoginPref } from '../lib/openAtLoginPref'
import { useBoolPref } from './useBoolPref'

/** App Settings toggle: open at Windows login (desktop). */
export function useOpenAtLogin(): {
  openAtLogin: boolean
  setOpenAtLogin: (on: boolean) => void
} {
  const [openAtLogin, set] = useBoolPref(openAtLoginPref)
  const setOpenAtLogin = useCallback(
    (on: boolean) => {
      set(on)
      void syncDesktopOpenAtLogin(on)
    },
    [set],
  )
  return { openAtLogin, setOpenAtLogin }
}
