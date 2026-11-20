import { request } from '../http'
import type {
  ApiResponse,
  Product,
  ProductInput,
  ProductModel
} from './types'

const baseURL = '/device/product'

const productApi = {
  getAllProduct(): Promise<ApiResponse<Product[]>> {
    return request<Product[]>({
      url: baseURL,
      method: 'get'
    })
  },

  getProductById(id: number): Promise<ApiResponse<Product>> {
    return request<Product>({
      url: `${baseURL}/${id}`,
      method: 'get'
    })
  },

  getProduct(params: Partial<Product>): Promise<ApiResponse<Product[]>> {
    const id = params.ID ?? params.id
    if (id) {
      return this.getProductById(id) as unknown as Promise<ApiResponse<Product[]>>
    }
    return request<Product[]>({
      url: `${baseURL}/by`,
      method: 'get',
      params
    })
  },

  createProduct(params: ProductInput): Promise<ApiResponse<Product>> {
    return request<Product>({
      url: baseURL,
      method: 'post',
      data: params
    })
  },

  updateProduct(id: number, params: Partial<ProductInput>): Promise<ApiResponse<Product>> {
    return request<Product>({
      url: `${baseURL}/${id}`,
      method: 'put',
      data: params
    })
  },

  deleteProduct(id: number): Promise<ApiResponse<null>> {
    return request<null>({
      url: `${baseURL}/${id}`,
      method: 'delete'
    })
  },

  getProductModel(id: number): Promise<ApiResponse<ProductModel>> {
    return request<ProductModel>({
      url: `${baseURL}/${id}/model`,
      method: 'get'
    })
  },

  updateProductModel(id: number, model: ProductModel): Promise<ApiResponse<null>> {
    return request<null>({
      url: `${baseURL}/${id}/model`,
      method: 'put',
      data: model
    })
  }
}

export default productApi
