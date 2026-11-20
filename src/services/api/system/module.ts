import { request } from '../../http'
import type { ApiResponse } from '../types'
import type { Module, ModuleInput } from './types'

const baseURL = '/auth/api/v1/modules'

const moduleApi = {
  getAllModules(): Promise<ApiResponse<Module[]>> {
    return request<Module[]>({
      url: baseURL,
      method: 'get'
    })
  },

  getModuleById(id: number): Promise<ApiResponse<Module>> {
    return request<Module>({
      url: `${baseURL}/${id}`,
      method: 'get'
    })
  },

  createModule(params: ModuleInput): Promise<ApiResponse<Module>> {
    return request<Module>({
      url: baseURL,
      method: 'post',
      data: params
    })
  },

  updateModule(
    id: number,
    params: Partial<ModuleInput>
  ): Promise<ApiResponse<Module>> {
    return request<Module>({
      url: `${baseURL}/${id}`,
      method: 'put',
      data: params
    })
  },

  deleteModule(id: number): Promise<ApiResponse<null>> {
    return request<null>({
      url: `${baseURL}/${id}`,
      method: 'delete'
    })
  }
}

export default moduleApi
