import { useEffect, useRef } from 'react'

type Props = {
  areas: { id: string; title: string }[]
  current: string
  onGoTo: (id: string) => void
}

/** The buttons of the areas, on one line that scrolls when they are many. */
export function AreaBar({ areas, current, onGoTo }: Props) {
  const strip = useRef<HTMLDivElement>(null)

  // Keep the lit one in sight.
  useEffect(() => {
    const row = strip.current
    const lit = row?.querySelector<HTMLElement>('[aria-current]')
    if (!row || !lit) return
    const box = row.getBoundingClientRect()
    const at = lit.getBoundingClientRect()
    // Not scrollIntoView, which would also move the page.
    if (at.left < box.left) row.scrollLeft -= box.left - at.left + 24
    else if (at.right > box.right) row.scrollLeft += at.right - box.right + 24
  }, [current, areas.length])

  // The wheel over the bar moves along it, when there is more than fits.
  useEffect(() => {
    const row = strip.current
    if (!row) return
    const onWheel = (e: WheelEvent) => {
      if (row.scrollWidth <= row.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return
      e.preventDefault()
      row.scrollLeft += e.deltaY
    }
    // Not `onWheel` of React, which cannot prevent the page from scrolling.
    row.addEventListener('wheel', onWheel, { passive: false })
    return () => row.removeEventListener('wheel', onWheel)
  }, [])

  return (
    <div className="knowledge-strip" ref={strip}>
      {areas.map((area) => (
        <button
          key={area.id}
          type="button"
          className="knowledge-area"
          aria-current={current === area.id || undefined}
          onClick={() => onGoTo(area.id)}
        >
          {area.title}
        </button>
      ))}
    </div>
  )
}
