import { request } from '../http'
import type {
  ApiResponse,
  ChannelInstance,
  ChannelInstanceInput,
  PageQuery
} from './types'

const baseURL = '/device/channel/instance'

export interface ChannelQuery extends PageQuery {
  product_id?: number
  channel_type?: string
}

const channelApi = {
  list(params?: ChannelQuery): Promise<ApiResponse<ChannelInstance[]>> {
    return request<ChannelInstance[]>({
      url: baseURL,
      method: 'get',
      params
    })
  },

  getById(id: number): Promise<ApiResponse<ChannelInstance>> {
    return request<ChannelInstance>({
      url: `${baseURL}/${id}`,
      method: 'get'
    })
  },

  create(params: ChannelInstanceInput): Promise<ApiResponse<ChannelInstance>> {
    return request<ChannelInstance>({
      url: baseURL,
      method: 'post',
      data: params
    })
  },

  update(
    id: number,
    params: Partial<ChannelInstanceInput>
  ): Promise<ApiResponse<ChannelInstance>> {
    return request<ChannelInstance>({
      url: `${baseURL}/${id}`,
      method: 'put',
      data: params
    })
  },

  remove(id: number): Promise<ApiResponse<null>> {
    return request<null>({
      url: `${baseURL}/${id}`,
      method: 'delete'
    })
  },

  updateConfig(
    id: number,
    config: Record<string, unknown>
  ): Promise<ApiResponse<null>> {
    return request<null>({
      url: `${baseURL}/${id}/config`,
      method: 'put',
      data: config
    })
  },

  start(id: number): Promise<ApiResponse<unknown>> {
    return request<unknown>({
      url: `${baseURL}/${id}/start`,
      method: 'post'
    })
  },

  stop(id: number): Promise<ApiResponse<unknown>> {
    return request<unknown>({
      url: `${baseURL}/${id}/stop`,
      method: 'post'
    })
  },

  restart(id: number): Promise<ApiResponse<unknown>> {
    return request<unknown>({
      url: `${baseURL}/${id}/restart`,
      method: 'post'
    })
  }
}

export default channelApi
