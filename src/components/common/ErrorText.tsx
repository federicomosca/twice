import type { ReactNode } from 'react'

/** What went wrong, where it went wrong; nothing while there is nothing to say. */
export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null
  return (
    <p className="error-text" role="alert">
      {children}
    </p>
  )
}
