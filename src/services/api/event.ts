import { request } from '../http'
import type {
  ApiResponse,
  RuntimeEvent,
  RuntimeEventQuery
} from './types'

const eventApi = {
  list(params?: RuntimeEventQuery): Promise<ApiResponse<RuntimeEvent[]>> {
    return request<RuntimeEvent[]>({
      url: '/runtime/events',
      method: 'get',
      params
    })
  }
}

export default eventApi
