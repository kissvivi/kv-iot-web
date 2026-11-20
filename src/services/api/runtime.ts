import { request } from '../http'
import type {
  ApiResponse,
  ChannelStatus,
  PointSample
} from './types'

const channelsURL = '/runtime/channels'

const runtimeApi = {
  listChannels(): Promise<ApiResponse<ChannelStatus[]>> {
    return request<ChannelStatus[]>({
      url: channelsURL,
      method: 'get'
    })
  },

  getChannelStatus(id: number): Promise<ApiResponse<ChannelStatus>> {
    return request<ChannelStatus>({
      url: `${channelsURL}/${id}/status`,
      method: 'get'
    })
  },

  startChannel(id: number): Promise<ApiResponse<ChannelStatus>> {
    return request<ChannelStatus>({
      url: `${channelsURL}/${id}/start`,
      method: 'post'
    })
  },

  stopChannel(id: number): Promise<ApiResponse<ChannelStatus>> {
    return request<ChannelStatus>({
      url: `${channelsURL}/${id}/stop`,
      method: 'post'
    })
  },

  restartChannel(id: number): Promise<ApiResponse<ChannelStatus>> {
    return request<ChannelStatus>({
      url: `${channelsURL}/${id}/restart`,
      method: 'post'
    })
  },

  testChannel(id: number): Promise<ApiResponse<ChannelStatus>> {
    return request<ChannelStatus>({
      url: `${channelsURL}/${id}/test`,
      method: 'post'
    })
  },

  testPointBinding(
    deviceId: number,
    bindingId: number
  ): Promise<ApiResponse<{ channel_id: string; duration_ms: number; samples: PointSample[] }>> {
    return request<{ channel_id: string; duration_ms: number; samples: PointSample[] }>({
      url: `/runtime/devices/${deviceId}/point-bindings/${bindingId}/test`,
      method: 'post'
    })
  }
}

export default runtimeApi
