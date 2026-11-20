import { request } from '../http'
import type {
  ApiResponse,
  CommandResult,
  DeviceShareGrant,
  PublicDeviceSnapshot
} from './types'

const runtimeBaseURL = '/runtime'

function shareHeaders(token: string): Record<string, string> {
  return {
    'X-Device-Share-Token': token
  }
}

const deviceShareApi = {
  create(deviceId: number, ttlHours = 24): Promise<ApiResponse<DeviceShareGrant>> {
    return request<DeviceShareGrant>({
      url: `${runtimeBaseURL}/devices/${deviceId}/share`,
      method: 'post',
      data: { ttl_hours: ttlHours }
    })
  },

  getSnapshot(
    deviceId: number,
    token: string
  ): Promise<ApiResponse<PublicDeviceSnapshot>> {
    return request<PublicDeviceSnapshot>({
      url: `${runtimeBaseURL}/public/devices/${deviceId}`,
      method: 'get',
      headers: shareHeaders(token),
      skipAuth: true
    })
  },

  execute(
    deviceId: number,
    token: string,
    actionIdentifier: string,
    input: unknown
  ): Promise<ApiResponse<CommandResult>> {
    return request<CommandResult>({
      url: `${runtimeBaseURL}/public/devices/${deviceId}/commands`,
      method: 'post',
      data: {
        action_identifier: actionIdentifier,
        input
      },
      headers: shareHeaders(token),
      skipAuth: true
    })
  },

  getCommand(
    deviceId: number,
    token: string,
    requestId: string
  ): Promise<ApiResponse<CommandResult>> {
    return request<CommandResult>({
      url: `${runtimeBaseURL}/public/devices/${deviceId}/commands/${encodeURIComponent(requestId)}`,
      method: 'get',
      headers: shareHeaders(token),
      skipAuth: true
    })
  }
}

export default deviceShareApi
