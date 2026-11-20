import { request } from '../../http'
import type { ApiResponse } from '../types'
import type { SystemUser, UserInput } from './types'

const baseURL = '/auth/api/v1/users'

const userApi = {
  getAllUsers(): Promise<ApiResponse<SystemUser[]>> {
    return request<SystemUser[]>({
      url: baseURL,
      method: 'get'
    })
  },

  getUserById(id: number): Promise<ApiResponse<SystemUser>> {
    return request<SystemUser>({
      url: `${baseURL}/${id}`,
      method: 'get'
    })
  },

  createUser(params: UserInput): Promise<ApiResponse<SystemUser>> {
    return request<SystemUser>({
      url: baseURL,
      method: 'post',
      data: params
    })
  },

  updateUser(
    id: number,
    params: Partial<UserInput>
  ): Promise<ApiResponse<SystemUser>> {
    return request<SystemUser>({
      url: `${baseURL}/${id}`,
      method: 'put',
      data: params
    })
  },

  deleteUser(id: number): Promise<ApiResponse<null>> {
    return request<null>({
      url: `${baseURL}/${id}`,
      method: 'delete'
    })
  }
}

export default userApi
