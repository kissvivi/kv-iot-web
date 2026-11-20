import { request } from '../http'
import type {
  ApiResponse,
  DevicePointBinding,
  DevicePointBindingInput
} from './types'

const deviceBindingsURL = (deviceId: number) =>
  `/device/device/${deviceId}/point-bindings`

const bindingURL = (id: number) => `/device/point-bindings/${id}`

const devicePointBindingApi = {
  listByDevice(deviceId: number): Promise<ApiResponse<DevicePointBinding[]>> {
    return request<DevicePointBinding[]>({
      url: deviceBindingsURL(deviceId),
      method: 'get'
    })
  },

  create(
    deviceId: number,
    params: DevicePointBindingInput
  ): Promise<ApiResponse<DevicePointBinding>> {
    return request<DevicePointBinding>({
      url: deviceBindingsURL(deviceId),
      method: 'post',
      data: params
    })
  },

  update(
    id: number,
    params: Partial<DevicePointBindingInput>
  ): Promise<ApiResponse<DevicePointBinding>> {
    return request<DevicePointBinding>({
      url: bindingURL(id),
      method: 'put',
      data: params
    })
  },

  remove(id: number): Promise<ApiResponse<null>> {
    return request<null>({
      url: bindingURL(id),
      method: 'delete'
    })
  },

  syncFromProfile(deviceId: number): Promise<ApiResponse<DevicePointBinding[]>> {
    return request<DevicePointBinding[]>({
      url: `${deviceBindingsURL(deviceId)}/sync`,
      method: 'post'
    })
  }
}

export default devicePointBindingApi
