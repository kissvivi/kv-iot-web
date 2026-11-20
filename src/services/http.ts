import axios, {
  AxiosError,
  AxiosInstance,
  AxiosRequestConfig,
  AxiosResponse
} from 'axios'
import type { ApiErrorPayload, ApiResponse } from './api/types'
import { clearAuthStorage } from '../utils/auth'

export interface HttpClientRequestConfig extends AxiosRequestConfig {
  skipAuth?: boolean
  skipRequestId?: boolean
}

export class ApiError extends Error {
  code?: number
  requestId?: string
  status?: number
  data?: unknown

  constructor(message: string, payload: ApiErrorPayload = {}) {
    super(message)
    this.name = 'ApiError'
    this.code = payload.code
    this.requestId = payload.requestId
    this.status = payload.status
    this.data = payload.data
  }
}

const apiBaseURL = import.meta.env.VITE_API_BASE || '/api'

export const apiClient: AxiosInstance = axios.create({
  baseURL: apiBaseURL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json;charset=UTF-8'
  }
})

function createRequestId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID()
  }
  return `web-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function withBearerPrefix(token: string): string {
  return /^Bearer\s+/i.test(token) ? token : `Bearer ${token}`
}

function setHeader(
  config: AxiosRequestConfig,
  name: string,
  value: string
): void {
  const headers = config.headers as unknown as {
    set?: (headerName: string, headerValue: string) => void
  }
  if (typeof headers?.set === 'function') {
    headers.set(name, value)
    return
  }
  config.headers = {
    ...(config.headers as unknown as Record<string, string>),
    [name]: value
  } as AxiosRequestConfig['headers']
}

apiClient.interceptors.request.use(
  (config) => {
    const requestConfig = config as HttpClientRequestConfig
    const token = localStorage.getItem('token')

    if (token && !requestConfig.skipAuth) {
      setHeader(requestConfig, 'Authorization', withBearerPrefix(token))
    }
    const requestHeaders = requestConfig.headers as unknown as {
      get?: (headerName: string) => unknown
      [key: string]: unknown
    }
    const hasRequestId =
      typeof requestHeaders?.get === 'function'
        ? Boolean(requestHeaders.get('X-Request-ID'))
        : Boolean(requestHeaders?.['X-Request-ID'])
    if (!requestConfig.skipRequestId && !hasRequestId) {
      setHeader(requestConfig, 'X-Request-ID', createRequestId())
    }

    return requestConfig
  },
  (error) => Promise.reject(error)
)

function getHeader(response: AxiosResponse, name: string): string | undefined {
  const value = response.headers?.[name.toLowerCase()]
  return typeof value === 'string' ? value : undefined
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function normalizeResponse<T>(payload: unknown, response: AxiosResponse): ApiResponse<T> {
  const requestId = getHeader(response, 'x-request-id')

  if (isRecord(payload) && typeof payload.code === 'number') {
    return {
      code: payload.code,
      data: (payload.data ?? null) as T,
      msg: typeof payload.msg === 'string' ? payload.msg : '',
      requestId:
        typeof payload.requestId === 'string'
          ? payload.requestId
          : requestId
    }
  }

  if (isRecord(payload) && Object.prototype.hasOwnProperty.call(payload, 'data')) {
    return {
      code: 0,
      data: payload.data as T,
      msg:
        typeof payload.msg === 'string'
          ? payload.msg
          : typeof payload.message === 'string'
            ? payload.message
            : 'OK',
      requestId
    }
  }

  return {
    code: 0,
    data: payload as T,
    msg: 'OK',
    requestId
  }
}

function toApiError(error: AxiosError): ApiError {
  const response = error.response
  const responseData = response?.data
  const record = isRecord(responseData) ? responseData : undefined
  const errRecord = isRecord(record?.err) ? record.err : undefined
  const requestIdFromBody =
    typeof record?.requestId === 'string'
      ? record.requestId
      : typeof record?.request_id === 'string'
        ? record.request_id
        : undefined
  const requestId =
    requestIdFromBody ||
    (typeof response?.headers?.['x-request-id'] === 'string'
      ? response.headers['x-request-id']
      : undefined)
  const message =
    (typeof record?.msg === 'string' && record.msg) ||
    (typeof record?.message === 'string' && record.message) ||
    (typeof record?.error === 'string' && record.error) ||
    (typeof errRecord?.message === 'string' && errRecord.message) ||
    error.message ||
    '请求失败'

  return new ApiError(message, {
    code:
      typeof record?.code === 'number'
        ? record.code
        : response?.status,
    requestId,
    status: response?.status,
    data: responseData,
    cause: error
  })
}

apiClient.interceptors.response.use(
  (response) => {
    if (response.config.responseType !== 'blob' && response.config.responseType !== 'arraybuffer') {
      response.data = normalizeResponse(response.data, response)
      handleAuthStatus(
        response.data.code,
        response.data.msg,
        response.config as HttpClientRequestConfig
      )
    }
    return response
  },
  (error: AxiosError) => {
    const apiError = toApiError(error)
    handleAuthStatus(
      apiError.status || apiError.code,
      apiError.message,
      error.config as HttpClientRequestConfig | undefined
    )
    return Promise.reject(apiError)
  }
)

function handleAuthStatus(
  status: number | undefined,
  message: string,
  config?: HttpClientRequestConfig
): void {
  if (config?.skipAuth || (status !== 401 && status !== 403)) {
    return
  }

  window.dispatchEvent(
    new CustomEvent('kv-auth-error', {
      detail: {
        status,
        message
      }
    })
  )

  if (status !== 401) return
  clearAuthStorage()
  if (!window.location.hash.startsWith('#/')) {
    window.location.hash = '#/'
  } else if (window.location.hash !== '#/') {
    window.location.hash = '#/'
  }
}

export async function request<T = unknown>(
  config: HttpClientRequestConfig
): Promise<ApiResponse<T>> {
  const response = await apiClient.request<ApiResponse<T>>(config)
  return response.data
}

interface Http {
  get<T>(url: string, params?: unknown): Promise<ApiResponse<T>>
  post<T>(url: string, params?: unknown, config?: HttpClientRequestConfig): Promise<ApiResponse<T>>
  put<T>(url: string, params?: unknown, config?: HttpClientRequestConfig): Promise<ApiResponse<T>>
  patch<T>(url: string, params?: unknown, config?: HttpClientRequestConfig): Promise<ApiResponse<T>>
  delete<T>(url: string, config?: AxiosRequestConfig): Promise<ApiResponse<T>>
  upload<T>(url: string, file: unknown): Promise<ApiResponse<T>>
  download(url: string): void
  request: typeof request
  client: AxiosInstance
}

const http: Http = {
  get(url, params) {
    return request({ url, method: 'get', params })
  },
  post(url, params, config) {
    return request({ url, method: 'post', data: params, ...config })
  },
  put(url, params, config) {
    return request({ url, method: 'put', data: params, ...config })
  },
  patch(url, params, config) {
    return request({ url, method: 'patch', data: params, ...config })
  },
  delete(url, config) {
    return request({ url, method: 'delete', ...config })
  },
  upload(url, file) {
    return request({
      url,
      method: 'post',
      data: file,
      headers: { 'Content-Type': 'multipart/form-data' }
    })
  },
  download(url) {
    const iframe = document.createElement('iframe')
    iframe.style.display = 'none'
    iframe.src = url
    iframe.onload = () => {
      iframe.remove()
    }
    document.body.appendChild(iframe)
  },
  request,
  client: apiClient
}

export type { ApiErrorPayload, ApiResponse }
export default http
