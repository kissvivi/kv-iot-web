import { request } from '../http'
import type {
  ApiResponse,
  ProductProtocolProfile,
  ProtocolProfileInput
} from './types'

const productProfilesURL = (productId: number) =>
  `/device/product/${productId}/profiles`

const profileURL = (id: number) => `/device/profiles/${id}`

const protocolProfileApi = {
  listByProduct(productId: number): Promise<ApiResponse<ProductProtocolProfile[]>> {
    return request<ProductProtocolProfile[]>({
      url: productProfilesURL(productId),
      method: 'get'
    })
  },

  create(
    productId: number,
    params: ProtocolProfileInput
  ): Promise<ApiResponse<ProductProtocolProfile>> {
    return request<ProductProtocolProfile>({
      url: productProfilesURL(productId),
      method: 'post',
      data: params
    })
  },

  getById(id: number): Promise<ApiResponse<ProductProtocolProfile>> {
    return request<ProductProtocolProfile>({
      url: profileURL(id),
      method: 'get'
    })
  },

  update(
    id: number,
    params: Partial<ProtocolProfileInput>
  ): Promise<ApiResponse<ProductProtocolProfile>> {
    return request<ProductProtocolProfile>({
      url: profileURL(id),
      method: 'put',
      data: params
    })
  },

  remove(id: number): Promise<ApiResponse<null>> {
    return request<null>({
      url: profileURL(id),
      method: 'delete'
    })
  }
}

export default protocolProfileApi
