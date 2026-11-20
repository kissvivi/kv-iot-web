import { request } from '../http'
import type { ApiResponse } from './types'

export interface ILoginApiParams {
  username: string
  password: string
}

export interface IAuthApi {
  login(params: ILoginApiParams): Promise<ApiResponse<string>>
  register(params: ILoginApiParams): Promise<ApiResponse<string>>
}

const authApi: IAuthApi = {
  login(params) {
    return request<string>({
      url: '/auth/login',
      method: 'post',
      data: params,
      skipAuth: true
    })
  },

  register(params) {
    return request<string>({
      url: '/auth/reg',
      method: 'post',
      data: params,
      skipAuth: true
    })
  }
}

export default authApi
