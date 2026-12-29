import { useEffect, useRef, useState } from 'react'

/** After a click the button clicked stays lit while the page scrolls there. */
const SCROLL_MS = 900

/**
 * A long page made of areas, with a bar of buttons to reach each. The area
 * being read (`current`) is the one across the middle of the view.
 */
export function useAreas(ids: string[], first: string | undefined, onGoTo: (id: string) => void) {
  const areas = useRef(new Map<string, HTMLElement>())
  const holdUntil = useRef(0)
  const [current, setCurrent] = useState(first ?? ids[0])
  /** The area to scroll to, once it is on screen. */
  const [target, setTarget] = useState(first)
  /** Far enough down for a “back to top” button. */
  const [scrolled, setScrolled] = useState(false)

  const view = () => areas.current.get(ids[0])?.closest('main')

  useEffect(() => {
    const area = target ? areas.current.get(target) : undefined
    if (!area) return
    area.scrollIntoView({ block: 'start', behavior: 'smooth' })
    // Restart the highlight even when the same area is asked for twice.
    area.classList.remove('flash')
    void area.offsetWidth
    area.classList.add('flash')
    setTarget(undefined)
  }, [target])

  const order = ids.join()
  useEffect(() => {
    const ids = order.split(',')
    const findCurrent = () => {
      const main = areas.current.get(ids[0])?.closest('main')
      if (!main) return
      setScrolled(main.scrollTop > 240)
      if (Date.now() < holdUntil.current) return
      // At either end the first or last area may never reach the middle.
      if (main.scrollTop <= 4) return setCurrent(ids[0])
      if (main.scrollTop + main.clientHeight >= main.scrollHeight - 4) {
        return setCurrent(ids[ids.length - 1])
      }
      const box = main.getBoundingClientRect()
      const middle = box.top + box.height / 2
      const above = ids.filter((id) => {
        const area = areas.current.get(id)
        return area && area.getBoundingClientRect().top <= middle
      })
      setCurrent(above.at(-1) ?? ids[0])
    }
    // Scroll events do not bubble: listen while they go down.
    window.addEventListener('scroll', findCurrent, true)
    return () => window.removeEventListener('scroll', findCurrent, true)
  }, [order])

  const hold = (id: string) => {
    holdUntil.current = Date.now() + SCROLL_MS
    setCurrent(id)
  }

  return {
    current,
    scrolled,
    /** For the `ref` of each area. */
    area: (id: string) => (element: HTMLElement | null) => {
      if (element) areas.current.set(id, element)
      else areas.current.delete(id)
    },
    goTo(id: string) {
      hold(id)
      onGoTo(id)
      setTarget(id)
    },
    goToTop(behavior: ScrollBehavior) {
      hold(ids[0])
      view()?.scrollTo({ top: 0, behavior })
    },
  }
}
