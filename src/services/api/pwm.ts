import { request } from '../http'
import type { ApiResponse } from './types'

export interface PwmDiagnostic {
  severity: 'error' | 'warning' | 'info' | string
  code: string
  path: string
  message: string
  suggestions?: Array<{
    path: string
    value: unknown
  }>
}

export interface PwmVec3 {
  x: number
  y: number
  z: number
}

export interface PwmPoint2D {
  x: number
  y: number
}

export interface PwmMaterial {
  color: string
  metalness?: number
  roughness?: number
  opacity?: number
  transparent?: boolean
}

export interface PwmTransform {
  translate_mm: PwmVec3
  rotate_euler_deg: PwmVec3
}

export interface PwmPrimitive {
  id: string
  shape: string
  size_mm?: PwmVec3
  radius_mm?: number
  height_mm?: number
  depth_mm?: number
  width_mm?: number
  profile_mm?: PwmPoint2D[]
  path_mm?: PwmVec3[]
  source_ref?: string
  count?: number
  step_mm?: PwmVec3
  children?: PwmPrimitive[]
  asset_ref?: string
  node_name?: string
  transform: PwmTransform
  material_ref?: string
  color?: string
}

export interface PwmManifestPort {
  key: string
  name: string
  kind: string
  media?: string
  direction: string
  position_mm: PwmVec3
  normal: PwmVec3
}

export interface PwmSceneManifest {
  language: string
  document_type: string
  source_id: string
  source_version: string
  display_name: string
  unit: string
  up_axis: string
  asset?: {
    asset_ref: string
    version: string
    normalize: {
      up_axis: string
      unit: string
      origin: string
      scale: number
    }
  }
  materials?: Record<string, PwmMaterial>
  primitives: PwmPrimitive[]
  ports: PwmManifestPort[]
  render_bindings?: Array<Record<string, unknown>>
  is_fallback?: boolean
}

export interface PwmCompileMetrics {
  bounding_box_mm: {
    length: number
    width: number
    height: number
  }
  triangle_count: number
  node_count: number
  port_count: number
  collision_count: number
  route_count?: number
  primitive_count: number
  material_count: number
  diagnostic_count: number
  compile_duration_ms: number
}

export interface PwmCompileResult {
  valid: boolean
  diagnostics: PwmDiagnostic[]
  canonical?: Record<string, unknown>
  manifest?: PwmSceneManifest
  layout?: PwmLayoutManifest
  metrics: PwmCompileMetrics
}

export interface PwmLayoutManifest {
  language: string
  document_type: string
  source_id: string
  source_version: string
  display_name: string
  coordinate_system: string
  space_ref: string
  nodes: PwmLayoutNode[]
  routes?: PwmSceneRoute[]
  connections?: Array<{
    id: string
    kind: string
    routing: string
    from: { instance_ref: string; port_ref: string; position_mm: PwmVec3 }
    to: { instance_ref: string; port_ref: string; position_mm: PwmVec3 }
  }>
  zones?: Array<Record<string, unknown>>
  layers?: Array<Record<string, unknown>>
  view?: Record<string, unknown>
}

export interface PwmSceneRoute {
  id: string
  name?: string
  kind: string
  layer_key?: string
  width_mm: number
  path_mm: PwmVec3[]
  direction?: string
  speed_mps?: number
  color?: string
  closed?: boolean
}

export interface PwmLayoutNode {
  id: string
  asset_ref: string
  asset_version: string
  layer_key?: string
  position_mm: PwmVec3
  rotation_euler_deg: PwmVec3
  scale: PwmVec3
  manifest: PwmSceneManifest
}

export interface PwmGeneratorMetadata {
  name: string
  version: string
  title: string
  description: string
  domain: string
  args: string[]
}

export interface PwmTemplateMetadata {
  key: string
  version: string
  asset_ref: string
  asset_version: string
  title: string
  domain: string
  category: string
  description: string
  tags: string[]
  source: string
}

export interface PwmCatalog {
  language: string
  generators: PwmGeneratorMetadata[]
  templates: PwmTemplateMetadata[]
}

export interface PwmSchemaSummary {
  language: string
  document_types: Record<string, Record<string, unknown>>
  geometry_modes: string[]
  primitive_types: string[]
  effect_types: string[]
  units: string[]
  generated_at: string
}

export interface PwmDraft {
  id: number
  document_type: string
  document_key: string
  version: string
  language: string
  display_name: string
  status: string
  canonical: Record<string, unknown>
  created_by?: string
  updated_by?: string
  created_at: string
  updated_at: string
}

export interface PwmDraftSaveResult {
  valid: boolean
  diagnostics: PwmDiagnostic[]
  document?: PwmDraft
}

const baseURL = '/device/pwm'

const pwmApi = {
  schema(): Promise<ApiResponse<PwmSchemaSummary>> {
    return request<PwmSchemaSummary>({
      url: `${baseURL}/schema`,
      method: 'get'
    })
  },

  catalog(): Promise<ApiResponse<PwmCatalog>> {
    return request<PwmCatalog>({
      url: `${baseURL}/catalog`,
      method: 'get'
    })
  },

  validate(source: string): Promise<ApiResponse<PwmCompileResult>> {
    return request<PwmCompileResult>({
      url: `${baseURL}/validate`,
      method: 'post',
      data: { source }
    })
  },

  compile(source: string): Promise<ApiResponse<PwmCompileResult>> {
    return request<PwmCompileResult>({
      url: `${baseURL}/compile`,
      method: 'post',
      data: { source }
    })
  },

  saveDocument(
    document: Record<string, unknown>
  ): Promise<ApiResponse<PwmDraftSaveResult>> {
    return request<PwmDraftSaveResult>({
      url: `${baseURL}/documents`,
      method: 'post',
      data: { document }
    })
  },

  listDocuments(
    documentType = 'asset_model'
  ): Promise<ApiResponse<PwmDraft[]>> {
    return request<PwmDraft[]>({
      url: `${baseURL}/documents`,
      method: 'get',
      params: { document_type: documentType }
    })
  }
}

export default pwmApi
