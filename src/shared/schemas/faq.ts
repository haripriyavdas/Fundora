import { z } from 'zod'

const slug = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, { error: 'Use lowercase words joined by hyphens.' })
  .max(60)

/** One entry in data/presets.json. Steps guide the student; they never apply on their behalf. */
export const PresetFileSchema = z.strictObject({
  id: slug,
  /** Example content to replace before launch. The seed warns about these; it isn't stored. */
  placeholder: z.boolean().optional(),
  question: z.string().trim().min(5).max(200),
  category: slug,
  steps: z.array(z.string().trim().min(1).max(400)).min(1).max(15),
  alternate_questions: z.array(z.string().trim().min(5).max(200)).max(20),
})

export const PresetFileListSchema = z.array(PresetFileSchema).superRefine((presets, ctx) => {
  const seen = new Set<string>()
  presets.forEach((preset, i) => {
    if (seen.has(preset.id))
      ctx.addIssue({ code: 'custom', path: [i, 'id'], message: `Duplicate id ${preset.id}` })
    seen.add(preset.id)
  })
})

/** POST /faq/search */
export const FaqSearchBody = z.strictObject({
  query: z
    .string({ error: 'Type a question.' })
    .trim()
    .min(3, { error: 'Type at least 3 characters.' })
    .max(300, { error: 'Keep your question under 300 characters.' }),
  category: slug.optional(),
})

export const FaqSearchResponse = z.discriminatedUnion('matched', [
  z.object({ matched: z.literal(false), suggestions: z.array(z.never()) }),
  z.object({
    matched: z.literal(true),
    best: z.object({ id: z.string(), question: z.string(), steps: z.array(z.string()) }),
    alternatives: z.array(z.object({ id: z.string(), question: z.string(), score: z.number() })),
  }),
])

export type PresetFile = z.infer<typeof PresetFileSchema>
export type FaqSearchBody = z.infer<typeof FaqSearchBody>
export type FaqSearchResponse = z.infer<typeof FaqSearchResponse>
