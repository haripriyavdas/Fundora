import { MessageCircleQuestion, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import { cn } from '@/lib/cn'
import { FaqSearch } from './FaqSearch'

/**
 * Floating Q&A button (bottom right) on every logged-in page. Opens a small panel with the
 * guide search. The panel stays mounted while closed so the last answer is still there.
 */
export function FaqWidget() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  // The page the panel was opened on. Following a link from an answer (e.g. Browse) closes it.
  const [openOn, setOpenOn] = useState<string | null>(null)
  const open = openOn === pathname
  const setOpen = (next: boolean) => setOpenOn(next ? pathname : null)
  const panelId = useId()
  const titleId = useId()
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    panelRef.current?.querySelector('input')?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpenOn(null)
      buttonRef.current?.focus()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  return (
    // Above the phone bottom nav (4rem + safe area); bottom corner on desktop
    <div className="fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 flex flex-col items-end gap-3 lg:right-8 lg:bottom-8">
      <div
        ref={panelRef}
        id={panelId}
        role="dialog"
        aria-labelledby={titleId}
        hidden={!open}
        className="max-h-[min(32rem,calc(100dvh-10rem))] w-[min(24rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-line bg-white p-5 shadow-xl animate-pop"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id={titleId} className="text-lg font-bold text-ink">
            {t('faq.title')}
          </h2>
          <button
            type="button"
            onClick={() => {
              setOpen(false)
              buttonRef.current?.focus()
            }}
            aria-label={t('faq.close')}
            className="-mt-1 -mr-2 flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-tile hover:text-ink"
          >
            <X aria-hidden className="size-5" />
          </button>
        </div>
        <FaqSearch className="mt-3" />
      </div>

      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={open ? t('faq.close') : t('faq.open')}
        className={cn(
          'flex size-14 items-center justify-center rounded-full bg-accent text-on-accent shadow-lg transition-colors hover:bg-accent-strong',
          'focus-visible:ring-4 focus-visible:ring-tile focus-visible:outline-none',
        )}
      >
        {open ? (
          <X aria-hidden className="size-6" />
        ) : (
          <MessageCircleQuestion aria-hidden className="size-6" strokeWidth={1.75} />
        )}
      </button>
    </div>
  )
}
