// npm run eval-presets → top-1 accuracy of the Q&A guide search against the seeded faq_presets
//
// Runs reworded questions and off-topic questions through the same vector search and threshold
// as POST /faq/search, using real Voyage embeddings and the real Atlas index. Not part of
// npm test: it needs the network, a VOYAGE_API_KEY and `npm run seed-presets` first.
// Prints every top score so SEARCH_THRESHOLD can be tuned.
import mongoose from 'mongoose'
import { env } from '../src/server/config/env.js'
import { nearestPhrasings, rankHits } from '../src/server/services/faq.js'
import { embed } from '../src/server/services/voyage.js'

/** Student questions and the preset each should find. Most are reworded; a few repeat an
 * alternate question from data/presets.json on purpose, to check those always match. */
const PARAPHRASES: [query: string, expected: string][] = [
  ['how to keep a scheme in my list so I can apply later', 'save-scheme'],
  ['I want to save this scholarship', 'save-scheme'],
  ['what papers should I keep ready for this scheme', 'documents-needed'],
  ['list of certificates needed for the scholarship', 'documents-needed'],
  ['I submitted my form on NSP, how do I update my status here', 'mark-applied'],
  ['change a scholarship from saved to applied', 'mark-applied'],
  ['which scholarships do I have to renew', 'renewal-due'],
  ['where do I check my renewal reminders', 'renewal-due'],
  ['who can I ask about my application on the government site', 'contact-official-portal'],
  ['helpdesk number for the scholarship portal', 'contact-official-portal'],
  ['how do I bookmark a scholarship', 'save-scheme'],
  ['documents required to apply', 'documents-needed'],
  ['where are my applied scholarships', 'find-my-applications'],
  ['how to mark scheme', 'mark-applied'],
  ['what does saved to apply mean', 'saved-to-apply'],
  ['how do I log out', 'logout'],
  ['will fundora apply for me', 'will-fundora-apply'],
]

/** Questions the guide doesn't cover: these should come back matched: false. */
const OFF_TOPIC = [
  'what is the capital of France',
  'best biryani place in Bengaluru',
  'how do I fix a flat bicycle tyre',
]

if (!env.VOYAGE_API_KEY) {
  console.error('VOYAGE_API_KEY is not set. Add it to .env or the environment.')
  process.exit(1)
}

await mongoose.connect(env.MONGODB_URI)
try {
  const queries = [...PARAPHRASES.map(([q]) => q), ...OFF_TOPIC]
  // One Voyage request for all queries (the free tier allows only a few requests a minute)
  const vectors = await embed(queries, 'query', env.VOYAGE_API_KEY)

  console.log(`Threshold (SEARCH_THRESHOLD): ${env.SEARCH_THRESHOLD}\n`)
  let correct = 0
  let rejected = 0
  for (const [i, query] of queries.entries()) {
    const hits = await nearestPhrasings(vectors[i])
    const result = rankHits(hits, env.SEARCH_THRESHOLD)
    const top = hits.reduce((a, b) => (b.score > a.score ? b : a), hits[0])
    const expected = i < PARAPHRASES.length ? PARAPHRASES[i][1] : null
    const got = result.matched ? result.best.id : 'no match'
    const pass = expected ? got === expected : !result.matched
    if (pass && expected) correct++
    if (pass && !expected) rejected++
    console.log(
      `${pass ? 'PASS' : 'FAIL'}  top ${top ? top.score.toFixed(4) : '-'} (${top?.presetId ?? '-'})` +
        `  got ${got}  want ${expected ?? 'no match'}\n      "${query}"`,
    )
  }

  const accuracy = (100 * correct) / PARAPHRASES.length
  console.log(`\nTop-1 accuracy: ${correct}/${PARAPHRASES.length} (${accuracy.toFixed(1)}%)`)
  console.log(`Off-topic correctly unmatched: ${rejected}/${OFF_TOPIC.length}`)
} finally {
  await mongoose.disconnect()
}
