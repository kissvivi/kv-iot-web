import { request } from '../http'
import type { ApiResponse } from './types'

export type DeviceApiAccessStatus = 'active' | 'revoked' | 'expired' | string

export interface DeviceApiCapabilityProperty {
  identifier: string
  name?: string
  available: boolean
  data_type?: string
  unit?: string
}

export interface DeviceApiCapabilityAction {
  identifier: string
  name?: string
  available: boolean
  input_schema?: unknown
}

export interface DeviceApiCapabilities {
  properties?: DeviceApiCapabilityProperty[]
  actions?: DeviceApiCapabilityAction[]
}

export interface DeviceApiAccess {
  id?: number
  ID?: number
  device_id?: number
  name: string
  status: DeviceApiAccessStatus
  properties?: string[]
  actions?: string[]
  property_scope_json?: string[] | string
  action_scope_json?: string[] | string
  key_masked?: string
  api_key_masked?: string
  keys?: DeviceApiKeyView[]
  expires_at?: string | null
  last_used_at?: string | null
  created_at?: string
  updated_at?: string
}

export interface DeviceApiKeyView {
  id?: number
  ID?: number
  access_id?: number
  key_prefix?: string
  key_masked?: string
  status?: DeviceApiAccessStatus
  expires_at?: string | null
  last_used_at?: string | null
  revoked_at?: string | null
  created_at?: string
}

export type DeviceApiAccessList =
  | DeviceApiAccess[]
  | {
      items?: DeviceApiAccess[]
      list?: DeviceApiAccess[]
      records?: DeviceApiAccess[]
    }

export interface DeviceApiAccessCreateInput {
  name: string
  expires_at?: string | null
  properties: string[]
  actions: string[]
}

export interface DeviceApiAccessCredential {
  access: DeviceApiAccess
  api_key: string
}

export interface DeviceApiAccessRotateResult {
  access?: DeviceApiAccess
  api_key: string
}

const baseURL = '/device/device'

const deviceApiAccessApi = {
  getCapabilities(
    deviceId: number
  ): Promise<ApiResponse<DeviceApiCapabilities>> {
    return request<DeviceApiCapabilities>({
      url: `${baseURL}/${deviceId}/api-capabilities`,
      method: 'get'
    })
  },

  getAccesses(
    deviceId: number
  ): Promise<ApiResponse<DeviceApiAccessList>> {
    return request<DeviceApiAccessList>({
      url: `${baseURL}/${deviceId}/api-accesses`,
      method: 'get'
    })
  },

  create(
    deviceId: number,
    input: DeviceApiAccessCreateInput
  ): Promise<ApiResponse<DeviceApiAccessCredential>> {
    return request<DeviceApiAccessCredential>({
      url: `${baseURL}/${deviceId}/api-accesses`,
      method: 'post',
      data: input
    })
  },

  revoke(accessId: number): Promise<ApiResponse<null>> {
    return request<null>({
      url: `${baseURL}/api-accesses/${accessId}/revoke`,
      method: 'post'
    })
  },

  rotate(
    accessId: number
  ): Promise<ApiResponse<DeviceApiAccessRotateResult>> {
    return request<DeviceApiAccessRotateResult>({
      url: `${baseURL}/api-accesses/${accessId}/rotate`,
      method: 'post'
    })
  }
}

export default deviceApiAccessApi
