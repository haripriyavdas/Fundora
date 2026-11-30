import type { FaqSearchBody, FaqSearchResponse } from '../../shared/schemas/index.js'
import { env } from '../config/env.js'
import { HttpError } from '../lib/httpError.js'
import { logger } from '../lib/logger.js'
import { FAQ_VECTOR_INDEX, FaqPreset } from '../models/FaqPreset.js'
import { embed } from './voyage.js'

/** One phrasing document returned by $vectorSearch. Never includes the embedding. */
export type PhrasingHit = { presetId: string; question: string; steps: string[]; score: number }

const unavailable = () =>
  new HttpError(
    503,
    'SEARCH_UNAVAILABLE',
    'Search isn’t working right now. Please try again later.',
  )

// Logs never include the query: students may type personal details into it.
export async function embedQuery(query: string): Promise<number[]> {
  if (!env.VOYAGE_API_KEY) {
    logger.error('faq search: VOYAGE_API_KEY is not set')
    throw unavailable()
  }
  try {
    const [vector] = await embed([query], 'query', env.VOYAGE_API_KEY)
    return vector
  } catch (err) {
    logger.error({ err }, 'faq search: embedding failed')
    throw unavailable()
  }
}

export async function nearestPhrasings(vector: number[], category?: string) {
  try {
    return await FaqPreset.aggregate<PhrasingHit>([
      {
        $vectorSearch: {
          index: FAQ_VECTOR_INDEX,
          path: 'embedding',
          queryVector: vector,
          numCandidates: 100,
          limit: 3,
          ...(category ? { filter: { category } } : {}),
        },
      },
      {
        $project: {
          _id: 0,
          presetId: 1,
          question: 1,
          steps: 1,
          score: { $meta: 'vectorSearchScore' },
        },
      },
    ])
  } catch (err) {
    logger.error({ err }, 'faq search: vector search failed')
    throw unavailable()
  }
}

/** Keeps the best-scoring phrasing per preset and applies the match threshold. */
export function rankHits(hits: PhrasingHit[], threshold: number): FaqSearchResponse {
  const best = new Map<string, PhrasingHit>()
  for (const hit of hits) {
    const seen = best.get(hit.presetId)
    if (!seen || hit.score > seen.score) best.set(hit.presetId, hit)
  }
  const ranked = [...best.values()].sort((a, b) => b.score - a.score)
  const [top, ...rest] = ranked
  if (!top || top.score < threshold) return { matched: false, suggestions: [] }
  return {
    matched: true,
    best: { id: top.presetId, question: top.question, steps: top.steps },
    alternatives: rest
      .slice(0, 2)
      .map((hit) => ({ id: hit.presetId, question: hit.question, score: hit.score })),
  }
}

export async function searchPresets({
  query,
  category,
}: FaqSearchBody): Promise<FaqSearchResponse> {
  const vector = await embedQuery(query)
  return rankHits(await nearestPhrasings(vector, category), env.SEARCH_THRESHOLD)
}
