import { request } from '../http'
import type {
  ApiResponse,
  CommandRequest,
  CommandResult
} from './types'

const commandApi = {
  execute(
    deviceId: number,
    params: CommandRequest
  ): Promise<ApiResponse<CommandResult>> {
    return request<CommandResult>({
      url: `/runtime/devices/${deviceId}/commands`,
      method: 'post',
      data: params
    })
  },

  getResult(requestId: string): Promise<ApiResponse<CommandResult>> {
    return request<CommandResult>({
      url: `/runtime/commands/${encodeURIComponent(requestId)}`,
      method: 'get'
    })
  }
}

export default commandApi
