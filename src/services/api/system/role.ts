import { request } from '../../http'
import type { ApiResponse } from '../types'
import type { Role, RoleInput } from './types'

const baseURL = '/auth/api/v1/roles'

const roleApi = {
  getAllRoles(): Promise<ApiResponse<Role[]>> {
    return request<Role[]>({
      url: baseURL,
      method: 'get'
    })
  },

  getRoleById(id: number): Promise<ApiResponse<Role>> {
    return request<Role>({
      url: `${baseURL}/${id}`,
      method: 'get'
    })
  },

  createRole(params: RoleInput): Promise<ApiResponse<Role>> {
    return request<Role>({
      url: baseURL,
      method: 'post',
      data: params
    })
  },

  updateRole(
    id: number,
    params: Partial<RoleInput>
  ): Promise<ApiResponse<Role>> {
    return request<Role>({
      url: `${baseURL}/${id}`,
      method: 'put',
      data: params
    })
  },

  deleteRole(id: number): Promise<ApiResponse<null>> {
    return request<null>({
      url: `${baseURL}/${id}`,
      method: 'delete'
    })
  }
}

export default roleApi
