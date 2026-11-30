import { model, Schema, type InferSchemaType } from 'mongoose'

export const FAQ_VECTOR_INDEX = 'faq_vector_index'

/**
 * Q&A guide presets, written only by scripts/seed-presets.ts from data/presets.json.
 *
 * One document per phrasing: the main question and each alternate question get their own
 * document and embedding, all carrying the same presetId and the preset's display fields.
 * This is simpler than averaging: no vector maths, every phrasing stays matchable on its own,
 * and the search just keeps the best score per presetId.
 *
 * The Atlas Vector Search index `faq_vector_index` (embedding + category filter) is created by
 * the seed, not here: search indexes aren't regular indexes and don't exist in test databases.
 */
const faqPresetSchema = new Schema(
  {
    presetId: { type: String, required: true },
    /** The phrasing this document's embedding was made from */
    text: { type: String, required: true },
    question: { type: String, required: true },
    category: { type: String, required: true },
    steps: { type: [String], required: true },
    alternate_questions: { type: [String], required: true },
    // select: false so a normal find never sends the vector anywhere
    embedding: { type: [Number], required: true, select: false },
    /** sha256 of question + alternate_questions; a change means re-embed */
    embedHash: { type: String, required: true },
    /** sha256 of the whole preset; a change means rewrite the display fields */
    contentHash: { type: String, required: true },
  },
  {
    collection: 'faq_presets',
    timestamps: { createdAt: false, updatedAt: 'updated_at' },
    strict: true,
  },
)

faqPresetSchema.index({ presetId: 1, text: 1 }, { unique: true })

export type FaqPresetFields = InferSchemaType<typeof faqPresetSchema>

export const FaqPreset = model('FaqPreset', faqPresetSchema)
