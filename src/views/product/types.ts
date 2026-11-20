import type {
  KvAction,
  KvEvent,
  KvProperty,
  Product,
  ProductModel,
  ProductPointBinding,
  ProductProtocolProfile,
  ProtocolType
} from '../../services/api/types'

export type PointKind = 'property' | 'action' | 'event'

export interface ProductRecord extends Product {
  status?: string
  device_count?: number
  protocol_profile_count?: number
  property_count?: number
  action_count?: number
  event_count?: number
}

export interface ProductFormState {
  name: string
  product_key: string
  channel_id: string
  desc: string
}

export interface PointEntry {
  key: string
  kind: PointKind
  id: number
  identifier: string
  name: string
  dataType: string
}

export interface ProtocolOption {
  value: ProtocolType
  label: string
  driver: string
  description: string
}

export const PROTOCOL_OPTIONS: ProtocolOption[] = [
  {
    value: 'mqtt',
    label: 'MQTT',
    driver: 'mqtt',
    description: '发布订阅消息、设备上行和动作下行'
  },
  {
    value: 'modbus_tcp',
    label: 'Modbus TCP',
    driver: 'modbus_tcp',
    description: '线圈、离散输入、输入寄存器和保持寄存器'
  },
  {
    value: 'tcp_raw',
    label: 'TCP Raw',
    driver: 'tcp_raw',
    description: '原始字节透传、调试和网关桥接'
  },
  {
    value: 'tcp_frame',
    label: 'TCP Frame',
    driver: 'tcp_frame',
    description: '按厂商报文组帧、校验和字段解析'
  }
]

const PROTOCOL_LABELS: Record<string, string> = {
  mqtt: 'MQTT',
  modbus_tcp: 'Modbus TCP',
  tcp_raw: 'TCP Raw',
  tcp_frame: 'TCP Frame',
  s7: 'S7'
}

export const POINT_KIND_LABELS: Record<PointKind, string> = {
  property: '属性',
  action: '动作',
  event: '事件'
}

export const READ_WRITE_LABELS: Record<string, string> = {
  r: '只读',
  w: '只写',
  rw: '读写'
}

export const REPORT_MODE_LABELS: Record<string, string> = {
  change: '变化上报',
  period: '周期上报',
  event: '事件上报',
  on_demand: '按需读取'
}

export const SEVERITY_LABELS: Record<string, string> = {
  info: '提示',
  warning: '警告',
  critical: '严重'
}

export function isSuccessCode(code?: number): boolean {
  return code === 0 || code === 200 || code === 2000
}

export function isApiSuccess(response?: { code?: number } | null): boolean {
  return Boolean(response && isSuccessCode(response.code))
}

export function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message
  }
  if (typeof error === 'string' && error) {
    return error
  }
  return fallback
}

export function getProductId(product?: Product | null): number {
  return Number(product?.ID ?? product?.id ?? 0)
}

export function getKvId(point?: KvProperty | KvAction | KvEvent | null): number {
  return Number(point?.ID ?? point?.id ?? 0)
}

export function getProfileId(profile?: ProductProtocolProfile | null): number {
  return Number(profile?.ID ?? profile?.id ?? 0)
}

export function getBindingId(binding?: ProductPointBinding | null): number {
  return Number(binding?.ID ?? binding?.id ?? 0)
}

export function normalizeProduct(raw: Product): ProductRecord {
  const source = raw as Product & Record<string, unknown>
  const id = Number(source.ID ?? source.id ?? 0)
  const status = String(source.status ?? 'enabled')

  return {
    ...raw,
    ID: id || undefined,
    id,
    name: String(source.name ?? source.Name ?? ''),
    desc: String(source.desc ?? source.Desc ?? ''),
    channel_id: String(source.channel_id ?? source.ChannelID ?? ''),
    product_key: String(source.product_key ?? source.ProductKey ?? ''),
    status,
    device_count: optionalNumber(source.device_count ?? source.deviceCount),
    protocol_profile_count: optionalNumber(
      source.protocol_profile_count ?? source.protocolProfileCount
    ),
    property_count: optionalNumber(source.property_count ?? source.propertyCount),
    action_count: optionalNumber(source.action_count ?? source.actionCount),
    event_count: optionalNumber(source.event_count ?? source.eventCount),
    CreatedAt: optionalString(source.CreatedAt ?? source.created_at),
    UpdatedAt: optionalString(source.UpdatedAt ?? source.updated_at)
  }
}

export function normalizeProductModel(payload: ProductModel, productId: number): ProductModel {
  const source = (payload ?? {}) as Partial<ProductModel> & Record<string, unknown>

  return {
    product_id: Number(source.product_id ?? source.ProductID ?? productId),
    properties: Array.isArray(source.properties)
      ? source.properties
      : Array.isArray(source.Properties)
        ? (source.Properties as KvProperty[])
        : [],
    actions: Array.isArray(source.actions)
      ? source.actions
      : Array.isArray(source.Actions)
        ? (source.Actions as KvAction[])
        : [],
    events: Array.isArray(source.events)
      ? source.events
      : Array.isArray(source.Events)
        ? (source.Events as KvEvent[])
        : []
  }
}

export function cloneProductModel(model: ProductModel): ProductModel {
  return {
    product_id: model.product_id,
    properties: model.properties.map((item) => ({ ...item })),
    actions: model.actions.map((item) => ({ ...item })),
    events: model.events.map((item) => ({ ...item }))
  }
}

export function modelPointTotal(model?: ProductModel | null): number {
  if (!model) return 0
  return model.properties.length + model.actions.length + model.events.length
}

export function pointEntriesFromModel(model?: ProductModel | null): PointEntry[] {
  if (!model) return []

  const entries: PointEntry[] = []
  for (const point of model.properties) {
    entries.push(toPointEntry('property', point))
  }
  for (const point of model.actions) {
    entries.push(toPointEntry('action', point))
  }
  for (const point of model.events) {
    entries.push(toPointEntry('event', point))
  }
  return entries
}

export function protocolLabel(protocol?: string): string {
  return PROTOCOL_LABELS[protocol ?? ''] ?? protocol ?? '未知协议'
}

export function protocolTagType(
  protocol?: string
): 'primary' | 'success' | 'warning' | 'info' | 'danger' {
  switch (protocol) {
    case 'modbus_tcp':
      return 'success'
    case 'mqtt':
      return 'primary'
    case 'tcp_frame':
      return 'warning'
    case 'tcp_raw':
      return 'info'
    default:
      return 'info'
  }
}

export function statusLabel(status?: string): string {
  switch (status) {
    case 'disabled':
      return '停用'
    case 'draft':
      return '草稿'
    case 'enabled':
      return '启用'
    default:
      return status || '启用'
  }
}

export function statusTagType(
  status?: string
): 'success' | 'warning' | 'info' | 'danger' {
  switch (status) {
    case 'enabled':
      return 'success'
    case 'disabled':
      return 'info'
    case 'draft':
      return 'warning'
    default:
      return 'success'
  }
}

export function formatDateTime(value?: string): string {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  })
}

export function getUpdatedAt(value: unknown): string {
  if (!value || typeof value !== 'object') return ''
  const record = value as Record<string, unknown>
  return optionalString(record.UpdatedAt ?? record.updated_at) ?? ''
}

export function validateJsonText(text: string, required = false): string {
  const value = text.trim()
  if (!value) {
    return required ? '请输入 JSON 配置' : ''
  }
  try {
    const parsed = JSON.parse(value)
    if (parsed === null || typeof parsed !== 'object') {
      return 'JSON 根节点必须是对象或数组'
    }
    return ''
  } catch (error) {
    return `JSON 格式错误：${getErrorMessage(error, '无法解析')}`
  }
}

export function prettyJsonText(text?: string, fallback = '{}'): string {
  const value = text?.trim()
  if (!value) return fallback
  try {
    return JSON.stringify(JSON.parse(value), null, 2)
  } catch {
    return text ?? fallback
  }
}

export function defaultProtocolSchema(protocolType?: string): string {
  const schema: Record<string, unknown> = {
    type: 'object',
    properties: {}
  }
  const properties = schema.properties as Record<string, unknown>

  switch (protocolType) {
    case 'modbus_tcp':
      properties.host = { type: 'string', description: '设备或网关地址' }
      properties.port = { type: 'integer', default: 502 }
      properties.unit_id = { type: 'integer', default: 1 }
      properties.timeout_ms = { type: 'integer', default: 3000 }
      properties.poll_interval_ms = { type: 'integer', default: 1000 }
      break
    case 'mqtt':
      properties.broker = { type: 'string', description: 'MQTT Broker 地址' }
      properties.client_id = { type: 'string' }
      properties.qos = { type: 'integer', enum: [0, 1] }
      break
    case 'tcp_raw':
      properties.host = { type: 'string' }
      properties.port = { type: 'integer' }
      properties.timeout_ms = { type: 'integer', default: 3000 }
      break
    case 'tcp_frame':
      properties.host = { type: 'string' }
      properties.port = { type: 'integer' }
      properties.encoding = { type: 'string', enum: ['hex', 'text'] }
      properties.timeout_ms = { type: 'integer', default: 3000 }
      break
  }

  return JSON.stringify(schema, null, 2)
}

export function defaultBindingConfig(
  protocolType?: string,
  kind: PointKind = 'property'
): string {
  let config: Record<string, unknown>

  switch (protocolType) {
    case 'modbus_tcp':
      config = {
        area: kind === 'action' ? 'coil' : 'holding_register',
        address: 0,
        data_type: kind === 'property' ? 'uint16' : 'bool',
        byte_order: 'big',
        word_order: 'big',
        scale: 1
      }
      break
    case 'mqtt':
      config = {
        topic: `devices/\${device_no}/${kind}`,
        payload_path: '$.value',
        qos: 1
      }
      break
    case 'tcp_frame':
      config = {
        request: {
          encoding: 'hex',
          template: ''
        },
        response: {
          fields: []
        },
        timeout_ms: 3000
      }
      break
    case 'tcp_raw':
      config = {
        encoding: 'hex',
        payload: '',
        timeout_ms: 3000
      }
      break
    default:
      config = {}
  }

  return JSON.stringify(config, null, 2)
}

function toPointEntry(
  kind: PointKind,
  point: KvProperty | KvAction | KvEvent
): PointEntry {
  const id = getKvId(point)
  const identifier = String(point.identifier ?? '')
  return {
    key: `${kind}:${id > 0 ? id : identifier}`,
    kind,
    id,
    identifier,
    name: String(point.name ?? ''),
    dataType:
      kind === 'property'
        ? String((point as KvProperty).dataType ?? '')
        : kind === 'action'
          ? 'action'
          : String((point as KvEvent).severity ?? 'event')
  }
}

function optionalNumber(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

function optionalString(value: unknown): string | undefined {
  if (value === null || value === undefined) return undefined
  return String(value)
}
