import request from 'supertest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { env } from '../config/env.js'
import { FaqPreset } from '../models/FaqPreset.js'
import { rankHits, type PhrasingHit } from '../services/faq.js'
import { embed, VoyageError } from '../services/voyage.js'
import { registeredAgent, testApp, useTestDb } from '../test/setup.js'

// Voyage can't be reached and the in-memory database has no $vectorSearch: stand in for both
vi.mock('../services/voyage.js', async (original) => ({
  ...(await original<typeof import('../services/voyage.js')>()),
  embed: vi.fn(),
}))

useTestDb()

const VECTOR = Array.from({ length: 1024 }, () => 0.01)
const hit = (presetId: string, score: number): PhrasingHit => ({
  presetId,
  question: `Question for ${presetId}`,
  steps: ['Step one', 'Step two'],
  score,
})
const searchReturns = (hits: PhrasingHit[]) =>
  vi.spyOn(FaqPreset, 'aggregate').mockResolvedValue(hits as never)

beforeEach(() => {
  env.VOYAGE_API_KEY = 'test-key'
  env.SEARCH_THRESHOLD = 0.8
  vi.mocked(embed).mockReset().mockResolvedValue([VECTOR])
})
afterEach(() => vi.restoreAllMocks())

const search = async (body: object) => {
  const { agent } = await registeredAgent()
  return agent.post('/api/v1/faq/search').send(body)
}

describe('POST /faq/search', () => {
  it('returns the best preset and up to 2 alternatives, one per preset', async () => {
    const aggregate = searchReturns([
      hit('mark-as-applied', 0.91),
      hit('mark-as-applied', 0.88),
      hit('save-a-scholarship', 0.83),
    ])
    const res = await search({ query: 'how do I say I applied', category: 'tracker' })

    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      matched: true,
      best: {
        id: 'mark-as-applied',
        question: 'Question for mark-as-applied',
        steps: ['Step one', 'Step two'],
      },
      alternatives: [
        { id: 'save-a-scholarship', question: 'Question for save-a-scholarship', score: 0.83 },
      ],
    })
    expect(embed).toHaveBeenCalledWith(['how do I say I applied'], 'query', 'test-key')
    const [stage] = aggregate.mock.calls[0][0] as unknown as [
      { $vectorSearch: Record<string, unknown> },
    ]
    expect(stage.$vectorSearch).toMatchObject({
      index: 'faq_vector_index',
      numCandidates: 100,
      limit: 3,
      filter: { category: 'tracker' },
    })
  })

  it('leaves out the category filter when no category is sent', async () => {
    const aggregate = searchReturns([hit('mark-as-applied', 0.9)])
    await search({ query: 'how do I say I applied' })
    const [stage] = aggregate.mock.calls[0][0] as unknown as [
      { $vectorSearch: Record<string, unknown> },
    ]
    expect(stage.$vectorSearch).not.toHaveProperty('filter')
  })

  it('answers matched: false when the best score is under the threshold', async () => {
    searchReturns([hit('mark-as-applied', 0.79)])
    const res = await search({ query: 'what is the capital of France' })
    expect(res.body).toEqual({ matched: false, suggestions: [] })
  })

  it('never sends an embedding back', async () => {
    searchReturns([{ ...hit('mark-as-applied', 0.9), embedding: VECTOR } as PhrasingHit])
    const res = await search({ query: 'how do I say I applied' })
    expect(JSON.stringify(res.body)).not.toContain('embedding')
  })

  it('rejects a missing, short or unknown-field body', async () => {
    const { agent } = await registeredAgent()
    for (const body of [{}, { query: 'hi' }, { query: 'valid question', role: 'admin' }]) {
      const res = await agent.post('/api/v1/faq/search').send(body)
      expect(res.status).toBe(400)
      expect(res.body.error.code).toBe('VALIDATION_FAILED')
    }
    expect(embed).not.toHaveBeenCalled()
  })

  it('needs a logged-in student', async () => {
    const res = await request(testApp())
      .post('/api/v1/faq/search')
      .send({ query: 'valid question' })
    expect(res.status).toBe(401)
  })

  it('answers 503 with a clear message when Voyage fails', async () => {
    vi.mocked(embed).mockRejectedValue(new VoyageError('Voyage responded 500'))
    const res = await search({ query: 'how do I say I applied' })
    expect(res.status).toBe(503)
    expect(res.body.error).toEqual({
      code: 'SEARCH_UNAVAILABLE',
      message: 'Search isn’t working right now. Please try again later.',
    })
  })

  it('answers 503 when the API key is not set', async () => {
    env.VOYAGE_API_KEY = undefined
    const res = await search({ query: 'how do I say I applied' })
    expect(res.status).toBe(503)
    expect(embed).not.toHaveBeenCalled()
  })

  it('answers 503 when the vector search fails', async () => {
    vi.spyOn(FaqPreset, 'aggregate').mockRejectedValue(new Error('index not found') as never)
    const res = await search({ query: 'how do I say I applied' })
    expect(res.status).toBe(503)
    expect(res.body.error.code).toBe('SEARCH_UNAVAILABLE')
  })
})

describe('rankHits', () => {
  it('matches at exactly the threshold', () => {
    expect(rankHits([hit('a', 0.8)], 0.8).matched).toBe(true)
  })

  it('answers matched: false for no hits', () => {
    expect(rankHits([], 0.8)).toEqual({ matched: false, suggestions: [] })
  })
})
