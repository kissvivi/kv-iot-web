export interface ApiResponse<T = unknown> {
  code: number
  data: T
  msg: string
  requestId?: string
}

export interface ApiErrorPayload {
  code?: number
  msg?: string
  requestId?: string
  status?: number
  data?: unknown
  cause?: unknown
}

export interface PageQuery {
  page?: number
  pageSize?: number
  keyword?: string
}

export interface PagedResult<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

export interface Product {
  ID?: number
  id?: number
  name: string
  desc: string
  channel_id: string
  product_key: string
  property_count?: number
  action_count?: number
  event_count?: number
  CreatedAt?: string
  UpdatedAt?: string
}

export type ProductInput = Omit<Product, 'ID' | 'id' | 'CreatedAt' | 'UpdatedAt'>

export interface KvProperty {
  ID?: number
  id?: number
  name: string
  identifier: string
  dataType: string
  unit?: string
  is_rw?: 'r' | 'w' | 'rw' | string
  required?: boolean
  nullable?: boolean
  min_value?: number | null
  max_value?: number | null
  precision?: number
  enum_values?: string
  default_value?: string
  report_mode?: string
  product_key?: string
  product_id?: number
}

export interface KvAction {
  ID?: number
  id?: number
  name: string
  identifier: string
  product_key?: string
  product_id?: number
  input_schema?: string
  output_schema?: string
  timeout_ms?: number
  readback_required?: boolean
}

export interface KvEvent {
  ID?: number
  id?: number
  name: string
  identifier: string
  product_key?: string
  product_id?: number
  severity?: string
  data_schema?: string
}

export interface ProductModel {
  product_id: number
  properties: KvProperty[]
  actions: KvAction[]
  events: KvEvent[]
}

export type ProtocolType = 'mqtt' | 'modbus_tcp' | 'tcp_raw' | 'tcp_frame' | 's7' | string

export interface ProductProtocolProfile {
  ID?: number
  id?: number
  product_id: number
  protocol_type: ProtocolType
  driver_name: string
  profile_version: string
  config_schema: string
  status: string
  CreatedAt?: string
  UpdatedAt?: string
}

export type ProtocolProfileInput = Omit<
  ProductProtocolProfile,
  'ID' | 'id' | 'CreatedAt' | 'UpdatedAt'
>

export type PointKind = 'property' | 'action' | 'event'
export type CollectionMode = 'poll' | 'stream' | 'on_demand'

export interface ProductPointBinding {
  ID?: number
  id?: number
  profile_id: number
  point_kind: PointKind
  point_id: number
  collection_mode: CollectionMode
  poll_group?: string
  binding_config: string
  enabled: boolean
  CreatedAt?: string
  UpdatedAt?: string
}

export type ProductPointBindingInput = Omit<
  ProductPointBinding,
  'ID' | 'id' | 'CreatedAt' | 'UpdatedAt'
>

export interface ProductPointBindingValidationRequest {
  protocol_type: ProtocolType
  binding_config: string
}

export interface ProductPointBindingValidationResult {
  valid: boolean
  errors?: string[]
}

export interface Device {
  ID?: number
  id?: number
  name: string
  device_no: string
  desc: string
  product_id?: number
  product_key?: string
  profile_id?: number
  channel_instance_id?: number
  parent_device_id?: number
  status?: number
  last_seen_at?: string
  last_time?: string
  sub_device?: boolean
  CreatedAt?: string
  UpdatedAt?: string
}

export type DeviceInput = Omit<Device, 'ID' | 'id' | 'CreatedAt' | 'UpdatedAt'>

export interface DevicePointBinding {
  ID?: number
  id?: number
  device_id: number
  channel_instance_id?: number
  product_point_binding_id: number
  binding_override: string
  enabled: boolean
  CreatedAt?: string
  UpdatedAt?: string
}

export type DevicePointBindingInput = Omit<
  DevicePointBinding,
  'ID' | 'id' | 'CreatedAt' | 'UpdatedAt'
>

export interface ChannelInstance {
  ID?: number
  id?: number
  channel_id: string
  product_id?: number
  product_key?: string
  instance_name: string
  channel_type: ProtocolType
  config: string
  status: number
  running_port?: string
  start_up_time?: string
  last_heartbeat?: string
  error_msg?: string
  max_conn?: number
  current_conn?: number
  CreatedAt?: string
  UpdatedAt?: string
}

export type ChannelInstanceInput = Omit<
  ChannelInstance,
  'ID' | 'id' | 'CreatedAt' | 'UpdatedAt'
>

export type ChannelHealthState =
  | 'unknown'
  | 'starting'
  | 'online'
  | 'degraded'
  | 'offline'
  | 'error'
  | string

export interface ChannelStatus {
  channel_id: number
  health: ChannelHealthState
  connected?: boolean
  point_count?: number
  poll_groups?: RuntimePollGroup[]
  last_connected_at?: string
  last_error?: string
  reconnect_count?: number
  worker_count?: number
  updated_at?: string
}

export interface RuntimePollGroup {
  name: string
  interval_ms: number
  point_count: number
}

export type PointQuality =
  | 'good'
  | 'stale'
  | 'bad'
  | 'timeout'
  | 'protocol_error'
  | string

export interface PointSample {
  channel_id: string
  product_id: number
  product_key: string
  device_id: number
  device_no: string
  point_id: number
  point_identifier: string
  point_kind: PointKind
  data_type: string
  value: unknown
  quality: PointQuality
  timestamp: string
  sequence: number
}

export interface TelemetryQuery {
  point_identifier?: string
  from?: string
  to?: string
  limit?: number
}

export type CommandStatus = 'pending' | 'running' | 'succeeded' | 'failed' | 'timeout' | string

export interface CommandRequest {
  point_kind?: PointKind
  point_id?: number
  point_identifier?: string
  input?: unknown
  request_id?: string
  timeout_ms?: number
}

export interface CommandResult {
  request_id: string
  device_id?: number
  point_identifier?: string
  status: CommandStatus
  result?: unknown
  error?: string
  error_message?: string
  created_at?: string
  started_at?: string
  completed_at?: string
}

export interface RuntimeEventQuery extends PageQuery {
  device_id?: number
  point_identifier?: string
  severity?: string
  from?: string
  to?: string
}

export interface RuntimeEvent {
  ID?: number
  id?: number
  device_id: number
  device_no?: string
  point_id?: number
  point_identifier?: string
  event_identifier?: string
  name?: string
  severity?: string
  data?: unknown
  occurred_at: string
}

export interface DeviceShareGrant {
  token: string
  expires_at: string
  scope: string
}

export interface PublicDeviceProperty {
  identifier: string
  name: string
  data_type: string
  unit?: string
  read_write?: string
  precision?: number
  min_value?: number | null
  max_value?: number | null
  enum_values?: string
  default_value?: string
  value: unknown
  has_value: boolean
  quality?: PointQuality
  timestamp?: string
}

export interface PublicDeviceAction {
  identifier: string
  name: string
  input_schema?: string
  timeout_ms?: number
  readback_required: boolean
  available: boolean
}

export interface PublicDeviceSnapshot {
  device_id: number
  name: string
  device_no: string
  description: string
  product_id: number
  product_key: string
  product_name: string
  status: number
  last_seen_at?: string
  generated_at: string
  properties: PublicDeviceProperty[]
  actions: PublicDeviceAction[]
}
