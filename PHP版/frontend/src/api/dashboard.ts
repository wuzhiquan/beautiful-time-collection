import type { DashboardDto } from '@timebook/shared'
import { api } from './client'

export const dashboardApi = {
  get(): Promise<DashboardDto> {
    return api.get<DashboardDto>('/dashboard')
  },
}
