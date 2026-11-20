import type {
  ApiResponse,
  ChannelInstance,
  ChannelStatus,
  CommandStatus,
  PointQuality
} from '../../services/api/types'

export type StatusTagType = '' | 'success' | 'warning' | 'danger' | 'info'

export interface StatusMeta {
  label: string
  type: StatusTagType
}

export function assertSuccess<T>(response: ApiResponse<T>): T {
  if (response.code !== 0) {
    throw new Error(response.msg || '请求失败')
  }
  return response.data
}

export function extractArray<T>(
  data: T[] | { items?: T[]; list?: T[]; records?: T[] } | null | undefined
): T[] {
  if (Array.isArray(data)) {
    return data
  }
  if (!data) {
    return []
  }
  return data.items || data.list || data.records || []
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message
  }
  if (typeof error === 'string' && error) {
    return error
  }
  return '请求失败，请稍后重试'
}

export function isCancelError(error: unknown): boolean {
  return error === 'cancel' || error === 'close'
}

export function formatDateTime(value?: string): string {
  if (!value) {
    return '-'
  }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return value
  }
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  })
}

export function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === '') {
    return '-'
  }
  if (typeof value === 'string') {
    return value
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value)
  }
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

export function parseJsonRecord(value?: string): Record<string, unknown> {
  if (!value) {
    return {}
  }
  try {
    const parsed: unknown = JSON.parse(value)
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>
    }
  } catch {
    return {}
  }
  return {}
}

export function formatJson(value?: string): string {
  if (!value) {
    return '-'
  }
  try {
    return JSON.stringify(JSON.parse(value), null, 2)
  } catch {
    return value
  }
}

export function protocolLabel(protocol?: string): string {
  const labels: Record<string, string> = {
    mqtt: 'MQTT',
    modbus_tcp: 'Modbus TCP',
    tcp_raw: 'TCP Raw',
    tcp_frame: 'TCP Frame',
    s7: 'S7'
  }
  return labels[protocol || ''] || protocol || '未知协议'
}

export function channelAddress(channel?: ChannelInstance): string {
  if (!channel) {
    return '-'
  }
  const config = parseJsonRecord(channel.config)
  if (typeof config.broker === 'string' && config.broker) {
    return config.broker
  }
  const host =
    typeof config.host === 'string'
      ? config.host
      : typeof config.address === 'string'
        ? config.address
        : ''
  const port =
    typeof config.port === 'number' || typeof config.port === 'string'
      ? String(config.port)
      : ''
  if (host && port) {
    return `${host}:${port}`
  }
  return host || channel.running_port || '-'
}

export function channelId(channel?: ChannelInstance): number {
  return channel?.ID || channel?.id || 0
}

export function channelStatusKey(
  channel?: ChannelInstance,
  runtime?: ChannelStatus
): string {
  const runtimeRecord = runtime as
    | (ChannelStatus & { status?: string; state?: string })
    | undefined
  const rawRuntime =
    (typeof runtimeRecord?.health === 'string' && runtimeRecord.health) ||
    (typeof runtimeRecord?.status === 'string' && runtimeRecord.status) ||
    (typeof runtimeRecord?.state === 'string' && runtimeRecord.state) ||
    ''
  if (rawRuntime) {
    return rawRuntime
  }
  switch (channel?.status) {
    case 3:
      return 'error'
    case 2:
      return 'running'
    case 1:
      return 'enabled'
    case 0:
      return 'disabled'
    default:
      return 'unknown'
  }
}

export function channelStatusMeta(
  channel?: ChannelInstance,
  runtime?: ChannelStatus
): StatusMeta {
  const statusMap: Record<string, StatusMeta> = {
    running: { label: '运行', type: 'success' },
    online: { label: '运行', type: 'success' },
    connecting: { label: '连接中', type: 'info' },
    starting: { label: '连接中', type: 'info' },
    degraded: { label: '降级', type: 'warning' },
    offline: { label: '离线', type: 'info' },
    error: { label: '错误', type: 'danger' },
    stopped: { label: '停止', type: 'info' },
    disabled: { label: '停用', type: 'info' },
    unknown: { label: '未知', type: 'info' }
  }
  const statusKey = channelStatusKey(channel, runtime)
  if (statusMap[statusKey]) {
    return statusMap[statusKey]
  }

  const numericStatus = channel?.status
  if (numericStatus === 3) {
    return { label: '错误', type: 'danger' }
  }
  if (numericStatus === 2) {
    return { label: '运行', type: 'success' }
  }
  if (numericStatus === 1) {
    return { label: '已启用', type: 'info' }
  }
  if (numericStatus === 0) {
    return { label: '停用', type: 'info' }
  }
  return { label: '未知', type: 'info' }
}

export function isChannelRunning(status?: ChannelStatus): boolean {
  const record = status as
    | (ChannelStatus & { status?: string; state?: string })
    | undefined
  return (
    record?.health === 'running' ||
    record?.health === 'online' ||
    record?.status === 'running' ||
    record?.state === 'running'
  )
}

export function qualityMeta(quality?: PointQuality): StatusMeta {
  const map: Record<string, StatusMeta> = {
    good: { label: '正常', type: 'success' },
    stale: { label: '已过期', type: 'warning' },
    bad: { label: '异常', type: 'danger' },
    timeout: { label: '超时', type: 'danger' },
    protocol_error: { label: '协议错误', type: 'danger' }
  }
  return map[quality || ''] || { label: quality || '未知', type: 'info' }
}

export function commandStatusMeta(status?: CommandStatus): StatusMeta {
  const map: Record<string, StatusMeta> = {
    pending: { label: '待执行', type: 'info' },
    running: { label: '执行中', type: 'info' },
    succeeded: { label: '成功', type: 'success' },
    success: { label: '成功', type: 'success' },
    failed: { label: '失败', type: 'danger' },
    timeout: { label: '超时', type: 'warning' }
  }
  return map[status || ''] || { label: status || '未知', type: 'info' }
}

export function deviceStatusMeta(status?: number): StatusMeta {
  if (status === 1) {
    return { label: '在线', type: 'success' }
  }
  if (status === 0) {
    return { label: '离线', type: 'info' }
  }
  return { label: '未知', type: 'info' }
}
