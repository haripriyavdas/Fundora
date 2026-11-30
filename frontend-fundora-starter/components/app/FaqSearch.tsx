import { Search } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { FaqSearchResponse } from '@shared/schemas'
import { Alert } from '@/components/ui/Alert'
import { button } from '@/components/ui/button'
import { TextField } from '@/components/ui/TextField'
import { searchFaq } from '@/features/faq/api'
import { ApiError } from '@/lib/api'
import { cn } from '@/lib/cn'

const NSP_URL = 'https://scholarships.gov.in'

type State =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'done'; result: FaqSearchResponse }
  | { status: 'error'; message: string; field?: string }

/** Q&A guide: finds the closest preset question and shows its steps. No generated answers. */
export function FaqSearch({ className }: { className?: string }) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [state, setState] = useState<State>({ status: 'idle' })

  async function run(text: string) {
    setQuery(text)
    setState({ status: 'loading' })
    try {
      setState({ status: 'done', result: await searchFaq({ query: text }) })
    } catch (err) {
      const field = err instanceof ApiError ? err.fields.query : undefined
      setState({
        status: 'error',
        field,
        message: err instanceof ApiError && err.status === 503 ? 'unavailable' : 'failed',
      })
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (query.trim()) void run(query.trim())
  }

  const result = state.status === 'done' ? state.result : null

  return (
    <div className={className}>
      <form onSubmit={onSubmit} role="search" className="flex flex-col gap-3">
        <TextField
          label={t('faq.label')}
          placeholder={t('faq.placeholder')}
          hint={t('faq.hint')}
          error={state.status === 'error' ? state.field : undefined}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          maxLength={300}
        />
        <button
          type="submit"
          disabled={state.status === 'loading'}
          className={cn(button.ink, 'w-full')}
        >
          <Search aria-hidden className="size-4" />
          {state.status === 'loading' ? t('faq.searching') : t('faq.search')}
        </button>
      </form>

      <div aria-live="polite" className="mt-5 empty:hidden">
        {state.status === 'error' && !state.field && (
          <Alert tone="error">{t(`faq.${state.message}`)}</Alert>
        )}

        {result?.matched && (
          <div className="space-y-5 animate-fade-up">
            <section aria-labelledby="faq-answer">
              <h3 id="faq-answer" className="text-lg font-bold text-ink">
                {result.best.question}
              </h3>
              <ol className="mt-3 list-decimal space-y-2 pl-5 text-body marker:font-semibold marker:text-ink">
                {result.best.steps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </section>

            {result.alternatives.length > 0 && (
              <section aria-labelledby="faq-alternatives">
                <h3 id="faq-alternatives" className="text-sm font-semibold text-muted">
                  {t('faq.didYouMean')}
                </h3>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {result.alternatives.map((alt) => (
                    <li key={alt.id}>
                      <button
                        type="button"
                        onClick={() => void run(alt.question)}
                        className="rounded-full border border-line bg-surface px-3 py-1.5 text-left text-sm text-ink hover:bg-tile"
                      >
                        {alt.question}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}

        {result && !result.matched && (
          <Alert tone="info">
            <p className="font-semibold">{t('faq.noAnswer')}</p>
            <p className="mt-1">
              {t('faq.noAnswerText')}{' '}
              <a
                href={NSP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-brand underline"
              >
                {t('faq.nsp')}
              </a>{' '}
              {t('faq.or')}{' '}
              <Link to="/browse" className="font-semibold text-brand underline">
                {t('faq.browse')}
              </Link>
            </p>
          </Alert>
        )}
      </div>
    </div>
  )
}
