import { request } from '../../http'
import type { ApiResponse } from '../types'
import type { Permission, PermissionInput } from './types'

const rolePermissionsURL = (roleId: number) =>
  `/auth/api/v1/roles/${roleId}/permissions`

const permissionApi = {
  getRolePermissions(roleId: number): Promise<ApiResponse<Permission[]>> {
    return request<Permission[]>({
      url: rolePermissionsURL(roleId),
      method: 'get'
    })
  },

  assignPermissions(
    roleId: number,
    moduleIds: number[]
  ): Promise<ApiResponse<Permission[]>> {
    return request<Permission[]>({
      url: rolePermissionsURL(roleId),
      method: 'post',
      data: {
        module_ids: moduleIds
      }
    })
  },

  listPermissions(params?: {
    role_id?: number
    module_id?: number
  }): Promise<ApiResponse<Permission[]>> {
    return request<Permission[]>({
      url: '/auth/api/v1/permissions',
      method: 'get',
      params
    })
  },

  createPermission(params: PermissionInput): Promise<ApiResponse<Permission>> {
    return request<Permission>({
      url: '/auth/api/v1/permissions',
      method: 'post',
      data: params
    })
  },

  updatePermission(
    id: number,
    params: Partial<PermissionInput>
  ): Promise<ApiResponse<Permission>> {
    return request<Permission>({
      url: `/auth/api/v1/permissions/${id}`,
      method: 'put',
      data: params
    })
  },

  deletePermission(id: number): Promise<ApiResponse<null>> {
    return request<null>({
      url: `/auth/api/v1/permissions/${id}`,
      method: 'delete'
    })
  },

  deleteRoleModulePermission(
    roleId: number,
    moduleId: number
  ): Promise<ApiResponse<null>> {
    return request<null>({
      url: '/auth/api/v1/permissions',
      method: 'delete',
      params: {
        role_id: roleId,
        module_id: moduleId
      }
    })
  }
}

export default permissionApi
