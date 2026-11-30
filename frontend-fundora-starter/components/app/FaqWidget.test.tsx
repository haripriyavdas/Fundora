// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { searchFaq } from '@/features/faq/api'
import '@/i18n'
import { FaqWidget } from './FaqWidget'

vi.mock('@/features/faq/api', () => ({ searchFaq: vi.fn() }))

afterEach(cleanup)

function renderWidget() {
  render(
    <MemoryRouter>
      <FaqWidget />
    </MemoryRouter>,
  )
  return userEvent.setup()
}

describe('FaqWidget', () => {
  it('opens the question panel from the floating button and focuses the search box', async () => {
    const user = renderWidget()
    const toggle = screen.getByRole('button', { name: 'Ask a question' })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('dialog')).toBeNull()

    await user.click(toggle)

    expect(screen.getByRole('dialog', { name: 'How do I…?' })).toBeTruthy()
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(screen.getByLabelText('Ask a question about using Fundora'))
  })

  it('closes with Escape and returns focus to the button', async () => {
    const user = renderWidget()
    await user.click(screen.getByRole('button', { name: 'Ask a question' }))
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Ask a question' }))
  })

  it('keeps the last answer when closed and reopened', async () => {
    vi.mocked(searchFaq).mockResolvedValueOnce({
      matched: true,
      best: { id: 'find-my-applications', question: 'Where are they?', steps: ['Open it.'] },
      alternatives: [],
    })
    const user = renderWidget()
    await user.click(screen.getByRole('button', { name: 'Ask a question' }))
    await user.type(screen.getByLabelText('Ask a question about using Fundora'), 'my applied ones')
    await user.click(screen.getByRole('button', { name: 'Search' }))
    expect(await screen.findByText('Open it.')).toBeTruthy()

    const [close] = screen.getAllByRole('button', { name: 'Close questions' })
    await user.click(close)
    await user.click(screen.getByRole('button', { name: 'Ask a question' }))
    expect(screen.getByText('Open it.')).toBeTruthy()
  })
})
