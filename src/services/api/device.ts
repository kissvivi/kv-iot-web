import { request } from '../http'
import type {
  ApiResponse,
  Device,
  DeviceInput
} from './types'

const baseURL = '/device/device'

export interface DeviceQuery {
  id?: number
  device_no?: string
  product_id?: number
  product_key?: string
}

export interface IDeviceApi {
  createDevice(params: DeviceInput): Promise<ApiResponse<Device>>
  getAllDevice(): Promise<ApiResponse<Device[]>>
  getDevice(params: DeviceQuery): Promise<ApiResponse<Device | Device[]>>
  deleteDevice(id: number): Promise<ApiResponse<null>>
  updateDevice(id: number, params: Partial<DeviceInput>): Promise<ApiResponse<Device>>
}

const deviceApi: IDeviceApi = {
  createDevice(params) {
    return request<Device>({
      url: baseURL,
      method: 'post',
      data: params
    })
  },

  getAllDevice() {
    return request<Device[]>({
      url: baseURL,
      method: 'get'
    })
  },

  getDevice(params) {
    if (params.id) {
      return request<Device>({
        url: `${baseURL}/${params.id}`,
        method: 'get'
      })
    }
    return request<Device[]>({
      url: `${baseURL}/by`,
      method: 'get',
      params
    })
  },

  deleteDevice(id) {
    return request<null>({
      url: `${baseURL}/${id}`,
      method: 'delete'
    })
  },

  updateDevice(id, params) {
    return request<Device>({
      url: `${baseURL}/${id}`,
      method: 'put',
      data: params
    })
  }
}

export default deviceApi
