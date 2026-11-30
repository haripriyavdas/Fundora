import { Router } from 'express'
import { FaqSearchBody, type FaqSearchResponse } from '../../shared/schemas/index.js'
import { requireAuth } from '../middleware/requireAuth.js'
import { validate } from '../middleware/validate.js'
import { searchPresets } from '../services/faq.js'

/** The Q&A guide. Read-only: presets come from data/presets.json via npm run seed-presets. */
export const faqRouter = Router()

faqRouter.post('/search', requireAuth, validate({ body: FaqSearchBody }), async (req, res) => {
  res.json((await searchPresets(req.body as FaqSearchBody)) satisfies FaqSearchResponse)
})
