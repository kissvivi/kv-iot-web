import { request } from '../http'
import type {
  ApiResponse,
  ProductPointBinding,
  ProductPointBindingInput,
  ProductPointBindingValidationRequest,
  ProductPointBindingValidationResult
} from './types'

const profileBindingsURL = (profileId: number) =>
  `/device/profiles/${profileId}/point-bindings`

const bindingURL = (id: number) => `/device/point-bindings/${id}`

const pointBindingApi = {
  listByProfile(profileId: number): Promise<ApiResponse<ProductPointBinding[]>> {
    return request<ProductPointBinding[]>({
      url: profileBindingsURL(profileId),
      method: 'get'
    })
  },

  create(
    profileId: number,
    params: ProductPointBindingInput
  ): Promise<ApiResponse<ProductPointBinding>> {
    return request<ProductPointBinding>({
      url: profileBindingsURL(profileId),
      method: 'post',
      data: params
    })
  },

  update(
    id: number,
    params: Partial<ProductPointBindingInput>
  ): Promise<ApiResponse<ProductPointBinding>> {
    return request<ProductPointBinding>({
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

  validate(
    params: ProductPointBindingValidationRequest
  ): Promise<ApiResponse<ProductPointBindingValidationResult>> {
    return request<ProductPointBindingValidationResult>({
      url: '/device/point-bindings/validate',
      method: 'post',
      data: params
    })
  },

  reloadRuntime(profileId: number): Promise<ApiResponse<unknown[]>> {
    return request<unknown[]>({
      url: `/runtime/profiles/${profileId}/reload`,
      method: 'post'
    })
  }
}

export default pointBindingApi
