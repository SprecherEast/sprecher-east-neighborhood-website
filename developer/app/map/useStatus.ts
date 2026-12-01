import { useCallback, useState } from 'react'

/** A short message for screen readers (the page's live region), cleared after four seconds unless replaced. */
export function useStatus() {
  const [status, setStatus] = useState('')
  const say = useCallback((text: string) => {
    setStatus(text)
    window.setTimeout(() => setStatus((now) => (now === text ? '' : now)), 4000)
  }, [])
  return [status, say] as const
}
