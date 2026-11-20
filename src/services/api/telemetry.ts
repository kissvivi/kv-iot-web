import { request } from '../http'
import type {
  ApiResponse,
  PointSample,
  TelemetryQuery
} from './types'

const telemetryApi = {
  query(
    deviceId: number,
    params: TelemetryQuery
  ): Promise<ApiResponse<PointSample[]>> {
    return request<PointSample[]>({
      url: `/runtime/devices/${deviceId}/telemetry`,
      method: 'get',
      params
    })
  }
}

export default telemetryApi
