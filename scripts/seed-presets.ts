// npm run seed-presets               → validate data/presets.json, embed what changed, upsert
// npm run seed-presets -- --dry-run  → validate and show what would change, without Voyage or writes
//
// The only code that writes the faq_presets collection. Needs MONGODB_URI and VOYAGE_API_KEY
// (from the environment or .env). Each phrasing (question + each alternate) is its own document;
// see src/server/models/FaqPreset.ts for why. Only presets whose question or alternates changed
// are re-embedded. Presets removed from the file are deleted.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import mongoose from 'mongoose'
import { PresetFileListSchema, type PresetFile } from '../src/shared/schemas/faq.js'
import { FAQ_VECTOR_INDEX, FaqPreset } from '../src/server/models/FaqPreset.js'
import { EMBEDDING_DIMENSIONS, embed } from '../src/server/services/voyage.js'

const PRESETS_FILE = 'data/presets.json'
const dryRun = process.argv.includes('--dry-run')

if ((!process.env.MONGODB_URI || !process.env.VOYAGE_API_KEY) && existsSync('.env'))
  process.loadEnvFile('.env')
const uri = process.env.MONGODB_URI
const apiKey = process.env.VOYAGE_API_KEY
if (!uri?.startsWith('mongodb')) {
  console.error('MONGODB_URI is not set. Add it to .env or the environment.')
  process.exit(1)
}
if (!apiKey && !dryRun) {
  console.error('VOYAGE_API_KEY is not set. Add it to .env or the environment.')
  process.exit(1)
}

const parsed = PresetFileListSchema.safeParse(JSON.parse(readFileSync(PRESETS_FILE, 'utf8')))
if (!parsed.success) {
  for (const issue of parsed.error.issues)
    console.error(`  ${issue.path.join('.')}: ${issue.message}`)
  console.error(`Not seeding: ${PRESETS_FILE} has errors.`)
  process.exit(1)
}
const presets = parsed.data

const placeholders = presets.filter((p) => p.placeholder).map((p) => p.id)
if (placeholders.length > 0)
  console.warn(`Warning: placeholder presets to replace before launch: ${placeholders.join(', ')}`)

const sha256 = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const embedHash = (p: PresetFile) => sha256([p.question, p.alternate_questions])
const contentHash = (p: PresetFile) =>
  sha256([p.question, p.alternate_questions, p.category, p.steps])
/** The texts that get an embedding each, without repeats */
const phrasings = (p: PresetFile) => [...new Set([p.question, ...p.alternate_questions])]

const VECTOR_INDEX_DEFINITION = {
  name: FAQ_VECTOR_INDEX,
  type: 'vectorSearch',
  definition: {
    fields: [
      {
        type: 'vector',
        path: 'embedding',
        numDimensions: EMBEDDING_DIMENSIONS,
        similarity: 'cosine',
      },
      { type: 'filter', path: 'category' },
    ],
  },
}

async function ensureVectorIndex() {
  const collection = FaqPreset.collection
  try {
    const existing = await collection.listSearchIndexes(FAQ_VECTOR_INDEX).toArray()
    if (existing.length === 0) {
      await collection.createSearchIndex(VECTOR_INDEX_DEFINITION)
      console.log(
        `Created Atlas Vector Search index "${FAQ_VECTOR_INDEX}". Waiting for it to build…`,
      )
    }
  } catch (err) {
    console.error(`Could not create the search index automatically: ${(err as Error).message}`)
    console.error(
      'Create it in Atlas (Search & Vector Search → Create index → JSON editor) on the ' +
        `faq_presets collection with:\n${JSON.stringify(VECTOR_INDEX_DEFINITION, null, 2)}`,
    )
    return
  }
  // A new or rebuilding index isn't queryable straight away
  for (let i = 0; i < 60; i++) {
    const [index] = (await collection.listSearchIndexes(FAQ_VECTOR_INDEX).toArray()) as {
      queryable?: boolean
      status?: string
    }[]
    if (index?.queryable && index.status === 'READY') {
      console.log(`Index "${FAQ_VECTOR_INDEX}" is ready.`)
      return
    }
    await new Promise((resolve) => setTimeout(resolve, 2000))
  }
  console.warn(`Index "${FAQ_VECTOR_INDEX}" is still building; search will work once it's ready.`)
}

await mongoose.connect(uri)
try {
  const existing = await FaqPreset.find(
    {},
    { presetId: 1, text: 1, embedHash: 1, contentHash: 1 },
  ).lean()
  const stored = new Map<string, { embedHash: string; contentHash: string; texts: Set<string> }>()
  for (const doc of existing) {
    const entry = stored.get(doc.presetId) ?? {
      embedHash: doc.embedHash,
      contentHash: doc.contentHash,
      texts: new Set<string>(),
    }
    // Mixed hashes across a preset's documents (an interrupted seed) count as changed
    if (entry.embedHash !== doc.embedHash) entry.embedHash = ''
    if (entry.contentHash !== doc.contentHash) entry.contentHash = ''
    entry.texts.add(doc.text)
    stored.set(doc.presetId, entry)
  }

  const reembed: PresetFile[] = []
  const rewrite: PresetFile[] = []
  const unchanged: string[] = []
  for (const preset of presets) {
    const entry = stored.get(preset.id)
    const sameTexts =
      entry?.texts.size === phrasings(preset).length &&
      phrasings(preset).every((t) => entry.texts.has(t))
    if (!entry || !sameTexts || entry.embedHash !== embedHash(preset)) reembed.push(preset)
    else if (entry.contentHash !== contentHash(preset)) rewrite.push(preset)
    else unchanged.push(preset.id)
  }
  const fileIds = new Set(presets.map((p) => p.id))
  const removed = [...stored.keys()].filter((id) => !fileIds.has(id))

  const db = mongoose.connection.db?.databaseName
  console.log(`${dryRun ? 'Dry run on' : 'Seeding'} database "${db}", collection faq_presets`)
  for (const [label, ids] of Object.entries({
    're-embedded': reembed.map((p) => p.id),
    'text updated': rewrite.map((p) => p.id),
    removed,
  })) {
    console.log(`  ${label}: ${ids.length}${ids.length > 0 ? `  (${ids.join(', ')})` : ''}`)
  }
  console.log(`  unchanged: ${unchanged.length}`)

  if (dryRun) {
    console.log('Dry run: nothing written.')
  } else {
    await FaqPreset.syncIndexes()
    const now = new Date()
    const display = (p: PresetFile) => ({
      question: p.question,
      category: p.category,
      steps: p.steps,
      alternate_questions: p.alternate_questions,
      embedHash: embedHash(p),
      contentHash: contentHash(p),
      updated_at: now,
    })

    // One Voyage request (batched) for every phrasing that needs a new embedding
    const texts = reembed.flatMap((p) => phrasings(p).map((text) => ({ preset: p, text })))
    const vectors =
      texts.length > 0
        ? await embed(
            texts.map((t) => t.text),
            'document',
            apiKey!,
          )
        : []
    if (texts.length > 0) console.log(`Embedded ${texts.length} phrasing(s) with Voyage.`)

    const ops = [
      ...texts.map(({ preset, text }, i) => ({
        updateOne: {
          filter: { presetId: preset.id, text },
          update: {
            $set: { presetId: preset.id, text, embedding: vectors[i], ...display(preset) },
          },
          upsert: true,
        },
      })),
      ...rewrite.map((preset) => ({
        updateMany: { filter: { presetId: preset.id }, update: { $set: display(preset) } },
      })),
      // Phrasings that were reworded or removed, and presets removed from the file
      ...reembed.map((preset) => ({
        deleteMany: { filter: { presetId: preset.id, text: { $nin: phrasings(preset) } } },
      })),
      ...(removed.length > 0 ? [{ deleteMany: { filter: { presetId: { $in: removed } } } }] : []),
    ]
    if (ops.length > 0) await FaqPreset.bulkWrite(ops, { timestamps: false })

    const count = await FaqPreset.countDocuments()
    console.log(
      `Done. faq_presets holds ${count} phrasing document(s) for ${presets.length} preset(s).`,
    )
    await ensureVectorIndex()
  }
} finally {
  await mongoose.disconnect()
}
