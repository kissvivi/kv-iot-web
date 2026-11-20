import { request } from '../http'
import type {
  ApiResponse,
  PointSample
} from './types'

const stateApi = {
  getDeviceState(deviceId: number): Promise<ApiResponse<PointSample[]>> {
    return request<PointSample[]>({
      url: `/runtime/devices/${deviceId}/state`,
      method: 'get'
    })
  },

  getPointState(
    deviceId: number,
    pointIdentifier: string
  ): Promise<ApiResponse<PointSample>> {
    return request<PointSample>({
      url: `/runtime/devices/${deviceId}/state/${encodeURIComponent(pointIdentifier)}`,
      method: 'get'
    })
  }
}

export default stateApi
