import type { FaqSearchBody, FaqSearchResponse } from '@shared/schemas'
import { apiPost } from '@/lib/api'

export const searchFaq = (body: FaqSearchBody) => apiPost<FaqSearchResponse>('/faq/search', body)
