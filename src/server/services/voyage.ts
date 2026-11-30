// Voyage AI embeddings over plain fetch, like services/email.ts. Takes the key as an argument
// (no config/env import) so scripts/seed-presets.ts can use it without the server's env vars.

const VOYAGE_URL = 'https://api.voyageai.com/v1/embeddings'
export const VOYAGE_MODEL = 'voyage-4'
export const EMBEDDING_DIMENSIONS = 1024
// Well under Voyage's per-request limit; keeps one failed request cheap to retry
const BATCH_SIZE = 128

/** Presets are embedded as `document`, student searches as `query`. */
export type InputType = 'document' | 'query'

/** Voyage failed or answered with something unexpected. Never carries the input text. */
export class VoyageError extends Error {}

type VoyageResponse = { data?: { embedding: number[]; index: number }[] }

/** One 1024-number embedding per text, in the same order. */
export async function embed(
  texts: string[],
  inputType: InputType,
  apiKey: string,
): Promise<number[][]> {
  const vectors: number[][] = []
  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const batch = texts.slice(i, i + BATCH_SIZE)
    let res: Response
    try {
      res = await fetch(VOYAGE_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: VOYAGE_MODEL,
          input: batch,
          input_type: inputType,
          output_dimension: EMBEDDING_DIMENSIONS,
        }),
        signal: AbortSignal.timeout(15_000),
      })
    } catch (err) {
      throw new VoyageError(`Voyage request failed: ${(err as Error).name}`)
    }
    if (!res.ok) throw new VoyageError(`Voyage responded ${res.status}`)

    const body = (await res.json().catch(() => null)) as VoyageResponse | null
    const data = [...(body?.data ?? [])].sort((a, b) => a.index - b.index)
    if (
      data.length !== batch.length ||
      data.some((d) => d.embedding?.length !== EMBEDDING_DIMENSIONS)
    ) {
      throw new VoyageError('Voyage returned an unexpected response')
    }
    vectors.push(...data.map((d) => d.embedding))
  }
  return vectors
}
