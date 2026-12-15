export interface AuthClaims {
  username: string
  roles: string[]
  permissions: string[]
  isAdmin: boolean
  exp?: number
  sub?: string
}

interface RawJwtClaims {
  username?: string
  roles?: string[]
  permissions?: string[]
  isAdmin?: boolean
  is_admin?: boolean
  exp?: number
  sub?: string
}

function decodeBase64Url(value: string): string {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/')
  const padding = normalized.length % 4
  const encoded = padding ? `${normalized}${'='.repeat(4 - padding)}` : normalized
  return decodeURIComponent(
    Array.from(atob(encoded))
      .map((char) => `%${char.charCodeAt(0).toString(16).padStart(2, '0')}`)
      .join('')
  )
}

export function normalizeToken(token?: string | null): string {
  return (token || '').replace(/^Bearer\s+/i, '').trim()
}

export function decodeAuthClaims(token?: string | null): AuthClaims | null {
  const rawToken = normalizeToken(token)
  if (!rawToken) return null

  const segments = rawToken.split('.')
  if (segments.length < 2) return null

  try {
    const payload = JSON.parse(decodeBase64Url(segments[1])) as RawJwtClaims
    return {
      username: payload.username || '',
      roles: Array.isArray(payload.roles) ? payload.roles : [],
      permissions: Array.isArray(payload.permissions) ? payload.permissions : [],
      isAdmin: Boolean(payload.isAdmin || payload.is_admin),
      exp: typeof payload.exp === 'number' ? payload.exp : undefined,
      sub: payload.sub
    }
  } catch {
    return null
  }
}

export function isTokenExpired(claims: AuthClaims | null): boolean {
  if (!claims?.exp) return false
  return claims.exp * 1000 <= Date.now()
}

export function hasPermission(
  claims: AuthClaims | null,
  permission?: string
): boolean {
  if (!permission) return true
  if (!claims) return false
  if (claims.isAdmin || claims.permissions.includes('*')) return true
  const required = permission.trim()
  if (!required) return true
  return claims.permissions.some((granted) => {
    if (granted === required) return true
    if (!granted.endsWith(':*')) return false
    return required.startsWith(granted.slice(0, -1))
  })
}

export function readStoredClaims(): AuthClaims | null {
  const token = localStorage.getItem('token')
  const claims = decodeAuthClaims(token)
  if (!claims || isTokenExpired(claims)) {
    return null
  }
  return claims
}

export function clearAuthStorage(): void {
  localStorage.removeItem('token')
  localStorage.removeItem('username')
}
