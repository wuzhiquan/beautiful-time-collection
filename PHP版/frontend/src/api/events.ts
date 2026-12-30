import type { EventPriority, ImportantEventDto } from '@timebook/shared'
import { api } from './client'

export interface EventInput {
  title: string
  eventAt: string
  allDay: boolean
  category: string
  priority: EventPriority
  notes?: string | null
}

export interface EventQuery {
  from?: string
  to?: string
  query?: string
}

export const eventsApi = {
  /** GET /events?from&to&query */
  async list(query: EventQuery = {}): Promise<ImportantEventDto[]> {
    const raw = await api.get<ImportantEventDto[] | { items: ImportantEventDto[] }>('/events', {
      from: query.from,
      to: query.to,
      query: query.query?.trim() || undefined,
    })
    if (Array.isArray(raw)) return raw
    if (raw && Array.isArray(raw.items)) return raw.items
    return []
  },

  create(input: EventInput): Promise<ImportantEventDto> {
    return api.post<ImportantEventDto>('/events', input)
  },

  update(id: string, input: EventInput): Promise<ImportantEventDto> {
    return api.put<ImportantEventDto>(`/events/${id}`, input)
  },

  remove(id: string): Promise<unknown> {
    return api.del<unknown>(`/events/${id}`)
  },
}
