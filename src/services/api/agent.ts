import { request } from '../http'
import type { ApiResponse } from './types'
import type { PwmCompileResult } from './pwm'

export interface AgentSession {
  ID?: number
  id?: number
  title: string
  status: string
  last_plan_id?: number
  CreatedAt?: string
  UpdatedAt?: string
}

export interface AgentMessage {
  ID?: number
  id?: number
  role: 'user' | 'assistant' | string
  content: string
  thinking?: string[]
  metadata_json?: string
  CreatedAt?: string
}

export interface AgentDocument {
  ID?: number
  id?: number
  original_name: string
  mime_type: string
  size_bytes: number
  status: string
  error_message?: string
}

export interface AgentProperty {
  name: string
  identifier: string
  dataType: string
  unit?: string
  is_rw?: string
  report_mode?: string
}

export interface AgentBinding {
  point_kind: string
  point_identifier: string
  collection_mode: string
  poll_group?: string
  binding_config: Record<string, unknown>
  enabled: boolean
}

export interface AgentChannel {
  mode: string
  existing_id?: number
  channel_id: string
  instance_name: string
  channel_type: string
  config: Record<string, unknown>
  max_conn?: number
}

export interface AgentDevice {
  name: string
  device_no: string
  desc?: string
  binding_overrides?: Record<string, Record<string, unknown>>
}

export interface AgentPlanPayload {
  schema_version: string
  intent: string
  summary: string
  product: {
    name: string
    product_key: string
    desc: string
  }
  model: {
    properties: AgentProperty[]
    actions: Array<Record<string, unknown>>
    events: Array<Record<string, unknown>>
  }
  profile: {
    protocol_type: string
    driver_name: string
    profile_version: string
    status: string
    bindings: AgentBinding[]
  }
  channel?: AgentChannel | null
  devices: AgentDevice[]
  assumptions?: string[]
  warnings?: string[]
  questions?: string[]
  evidence?: Array<Record<string, unknown>>
}

export interface AgentValidation {
  valid: boolean
  errors?: string[]
  warnings?: string[]
}

export interface AgentPlan {
  id: number
  session_id: number
  version: number
  status: string
  summary: string
  plan: AgentPlanPayload
  validation: AgentValidation
  result?: Record<string, unknown>
  content_hash: string
}

export interface AgentSessionView {
  session: AgentSession
  messages: AgentMessage[]
  documents: AgentDocument[]
  plan?: AgentPlan
}

export interface AgentChatResponse {
  session_id: number
  message: string
  thinking?: string[]
  plan?: AgentPlan
}

export interface AgentSettings {
  provider: string
  base_url: string
  model: string
  escalation_model: string
  has_api_key: boolean
  api_key_masked: string
  api_key_source: 'database' | 'environment' | string
  api_key_updated_at?: string
}

export interface UpdateAgentSettingsInput {
  provider?: string
  base_url?: string
  model?: string
  escalation_model?: string
  api_key?: string
  clear_api_key?: boolean
}

export interface PwmGenerationResponse {
  document_type: string
  session_id?: number
  message_id?: number
  provider: string
  model?: string
  summary: string
  source: string
  assumptions: string[]
  questions: string[]
  thinking: string[]
  attempts: number
  valid: boolean
  compile?: PwmCompileResult
}

const baseURL = '/agent'

export interface CreateAgentSessionInput {
  title?: string
  context?: {
    route: string
    entity_type?: string
    entity_id?: number
    entity_name?: string
    selected_tab?: string
  }
}

const agentApi = {
  listSessions(): Promise<ApiResponse<AgentSession[]>> {
    return request<AgentSession[]>({
      url: `${baseURL}/sessions`,
      method: 'get'
    })
  },

  createSession(params: CreateAgentSessionInput): Promise<ApiResponse<AgentSession>> {
    return request<AgentSession>({
      url: `${baseURL}/sessions`,
      method: 'post',
      data: params
    })
  },

  getSession(id: number): Promise<ApiResponse<AgentSessionView>> {
    return request<AgentSessionView>({
      url: `${baseURL}/sessions/${id}`,
      method: 'get'
    })
  },

  chat(id: number, message: string): Promise<ApiResponse<AgentChatResponse>> {
    return request<AgentChatResponse>({
      url: `${baseURL}/sessions/${id}/messages`,
      method: 'post',
      data: { message },
      timeout: 150000
    })
  },

  upload(id: number, file: File): Promise<ApiResponse<AgentDocument>> {
    const body = new FormData()
    body.append('file', file)
    return request<AgentDocument>({
      url: `${baseURL}/sessions/${id}/documents`,
      method: 'post',
      data: body,
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 150000
    })
  },

  getPlan(id: number): Promise<ApiResponse<AgentPlan>> {
    return request<AgentPlan>({
      url: `${baseURL}/plans/${id}`,
      method: 'get'
    })
  },

  applyPlan(id: number, planVersion: number, contentHash: string): Promise<ApiResponse<AgentPlan>> {
    return request<AgentPlan>({
      url: `${baseURL}/plans/${id}/apply`,
      method: 'post',
      data: {
        plan_version: planVersion,
        content_hash: contentHash
      },
      timeout: 150000
    })
  },

  getSettings(): Promise<ApiResponse<AgentSettings>> {
    return request<AgentSettings>({
      url: `${baseURL}/settings`,
      method: 'get'
    })
  },

  updateSettings(params: UpdateAgentSettingsInput): Promise<ApiResponse<AgentSettings>> {
    return request<AgentSettings>({
      url: `${baseURL}/settings`,
      method: 'put',
      data: params
    })
  },

  generatePWM(
    prompt: string,
    documentType: 'asset_model' | 'scene_layout' = 'asset_model',
    options?: {
      sessionId?: number
      currentDocument?: Record<string, unknown>
    }
  ): Promise<ApiResponse<PwmGenerationResponse>> {
    return request<PwmGenerationResponse>({
      url: `${baseURL}/pwm/generate`,
      method: 'post',
      data: {
        prompt,
        document_type: documentType,
        session_id: options?.sessionId || 0,
        current_document: options?.currentDocument
      },
      timeout: 150000
    })
  }
}

export default agentApi
