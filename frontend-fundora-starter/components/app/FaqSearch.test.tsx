// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { searchFaq } from '@/features/faq/api'
import '@/i18n'
import { ApiError } from '@/lib/api'
import { FaqSearch } from './FaqSearch'

vi.mock('@/features/faq/api', () => ({ searchFaq: vi.fn() }))
const search = vi.mocked(searchFaq)

beforeEach(() => search.mockReset())
afterEach(cleanup)

async function ask(text: string) {
  render(
    <MemoryRouter>
      <FaqSearch />
    </MemoryRouter>,
  )
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Ask a question about using Fundora'), text)
  await user.click(screen.getByRole('button', { name: 'Search' }))
  return user
}

describe('FaqSearch', () => {
  it('shows the matched steps as a numbered list and the alternatives', async () => {
    search.mockResolvedValue({
      matched: true,
      best: { id: 'mark-as-applied', question: 'How do I mark as applied?', steps: ['One', 'Two'] },
      alternatives: [{ id: 'save-a-scholarship', question: 'How do I save?', score: 0.82 }],
    })
    const user = await ask('I applied already')

    expect(search).toHaveBeenCalledWith({ query: 'I applied already' })
    expect(await screen.findByRole('heading', { name: 'How do I mark as applied?' })).toBeTruthy()
    const steps = within(document.querySelector('ol')!).getAllByRole('listitem')
    expect(steps.map((li) => li.textContent)).toEqual(['One', 'Two'])

    expect(screen.getByRole('heading', { name: 'Did you mean?' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'How do I save?' }))
    expect(search).toHaveBeenLastCalledWith({ query: 'How do I save?' })
  })

  it('shows "No answer found" with links to NSP and Browse', async () => {
    search.mockResolvedValue({ matched: false, suggestions: [] })
    await ask('best biryani in town')

    expect(await screen.findByText('No answer found')).toBeTruthy()
    const nsp = screen.getByRole('link', { name: 'National Scholarship Portal' })
    expect(nsp.getAttribute('href')).toBe('https://scholarships.gov.in')
    expect(nsp.getAttribute('target')).toBe('_blank')
    expect(nsp.getAttribute('rel')).toBe('noopener noreferrer')
    expect(
      screen.getByRole('link', { name: 'browse all schemes on Fundora' }).getAttribute('href'),
    ).toBe('/browse')
  })

  it('explains when search is unavailable', async () => {
    search.mockRejectedValueOnce(new ApiError(503, 'SEARCH_UNAVAILABLE', 'down'))
    await ask('how do I save')
    expect((await screen.findByRole('alert')).textContent).toContain(
      "Search isn't working right now",
    )
  })

  it('shows the field message for a too-short question', async () => {
    search.mockRejectedValueOnce(
      new ApiError(400, 'VALIDATION_FAILED', 'bad', { query: 'Type at least 3 characters.' }),
    )
    await ask('hi')
    expect(await screen.findByText('Type at least 3 characters.')).toBeTruthy()
  })
})
