export function setTestToken(): string
export function clearToken(): void
export function checkAuthStatus(): {
  hasToken: boolean
  username: string | null
  storeState: unknown
}
