import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useI18n } from '../hooks/useI18n'
import { useOfficeArrivalPrompt } from '../hooks/useOfficeArrivalPrompt'
import { TUTORIAL_STEPS } from '../lib/tutorialSteps'

type Rect = { top: number; left: number; width: number; height: number }

const PAD = 6
const GAP = 14
const MARGIN = 12

function findTarget(name: string | undefined): HTMLElement | null {
  if (!name) return null
  return document.querySelector<HTMLElement>(`[data-tour="${name}"]`)
}

type Props = {
  step: number
  onStep: (index: number) => void
  /** `finished` = reached the end; otherwise skipped / dismissed. */
  onClose: (finished: boolean) => void
}

/** Spotlight + card over the real UI. Missing targets fall back to a centered card. */
export function TutorialOverlay({ step, onStep, onClose }: Props) {
  const { t } = useI18n()
  const { officeArrivalPrompt, setOfficeArrivalPrompt } =
    useOfficeArrivalPrompt()
  const def = TUTORIAL_STEPS[step]!
  const last = step === TUTORIAL_STEPS.length - 1
  const [rect, setRect] = useState<Rect | null>(null)
  const [cardSize, setCardSize] = useState({ w: 340, h: 220 })
  const cardRef = useRef<HTMLDivElement>(null)

  const measure = useCallback(() => {
    const el = findTarget(def.target)
    if (!el) {
      setRect(null)
      return
    }
    const r = el.getBoundingClientRect()
    if (r.width === 0 && r.height === 0) {
      setRect(null)
      return
    }
    setRect({ top: r.top, left: r.left, width: r.width, height: r.height })
  }, [def.target])

  // The page behind the card is swapped by the parent; give it a few frames to render.
  useEffect(() => {
    measure()
    let frames = 0
    let raf = 0
    const tick = () => {
      measure()
      if (++frames < 12) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    window.addEventListener('resize', measure)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', measure)
    }
  }, [measure, step])

  useLayoutEffect(() => {
    const el = cardRef.current
    if (!el) return
    const { width, height } = el.getBoundingClientRect()
    setCardSize((prev) =>
      prev.w === width && prev.h === height ? prev : { w: width, h: height },
    )
  }, [step, rect])

  const goNext = useCallback(() => {
    if (last) onClose(true)
    else onStep(step + 1)
  }, [last, onClose, onStep, step])
  const goPrev = useCallback(() => {
    if (step > 0) onStep(step - 1)
  }, [onStep, step])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        onClose(false)
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        if ((e.target as HTMLElement | null)?.tagName === 'BUTTON') return
        e.preventDefault()
        e.stopPropagation()
        goNext()
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        e.stopPropagation()
        goPrev()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [goNext, goPrev, onClose])

  const vw = window.innerWidth
  const vh = window.innerHeight
  let cardStyle: React.CSSProperties
  if (rect) {
    const spaceRight = vw - (rect.left + rect.width + PAD) - GAP - MARGIN
    let left: number
    let top: number
    if (spaceRight >= cardSize.w) {
      left = rect.left + rect.width + PAD + GAP
      top = rect.top + rect.height / 2 - cardSize.h / 2
    } else {
      left = rect.left + rect.width / 2 - cardSize.w / 2
      const below = rect.top + rect.height + PAD + GAP
      top =
        below + cardSize.h + MARGIN <= vh
          ? below
          : rect.top - PAD - GAP - cardSize.h
    }
    left = Math.max(MARGIN, Math.min(left, vw - cardSize.w - MARGIN))
    top = Math.max(MARGIN, Math.min(top, vh - cardSize.h - MARGIN))
    cardStyle = { left, top }
  } else {
    cardStyle = {
      left: Math.max(MARGIN, (vw - cardSize.w) / 2),
      top: Math.max(MARGIN, (vh - cardSize.h) / 2),
    }
  }

  return (
    <div className="tour-root" role="dialog" aria-modal="true" aria-label={t(def.titleKey)}>
      {rect ? (
        <div
          className="tour-spot"
          style={{
            top: rect.top - PAD,
            left: rect.left - PAD,
            width: rect.width + PAD * 2,
            height: rect.height + PAD * 2,
          }}
        />
      ) : (
        <div className="tour-dim" />
      )}
      <div className="tour-card" ref={cardRef} style={cardStyle}>
        <div className="tour-step muted small">
          {t('tutorial.step')} {step + 1}/{TUTORIAL_STEPS.length}
        </div>
        <h2>{t(def.titleKey)}</h2>
        <p>{t(def.bodyKey)}</p>
        {def.action === 'officeArrival' ? (
          <label className="tour-check">
            <input
              type="checkbox"
              checked={officeArrivalPrompt}
              onChange={(e) => setOfficeArrivalPrompt(e.target.checked)}
            />
            <span>{t('tutorial.arrival.toggle')}</span>
          </label>
        ) : null}
        <div className="tour-actions">
          {last ? null : (
            <button type="button" className="ghost" onClick={() => onClose(false)}>
              {t('tutorial.skip')}
            </button>
          )}
          <span className="tour-spacer" />
          {step > 0 ? (
            <button type="button" className="ghost" onClick={goPrev}>
              {t('tutorial.prev')}
            </button>
          ) : null}
          <button type="button" autoFocus onClick={goNext}>
            {last ? t('tutorial.done') : t('tutorial.next')}
          </button>
        </div>
      </div>
    </div>
  )
}
