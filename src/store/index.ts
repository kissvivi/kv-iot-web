import { createStore } from 'vuex'
import {
  clearAuthStorage,
  decodeAuthClaims,
  hasPermission,
  isTokenExpired,
  normalizeToken,
  readStoredClaims,
  type AuthClaims
} from '../utils/auth'

export interface State {
  token: string | null
  username: string | null
  isLoggedIn: boolean
  claims: AuthClaims | null
}

const storedClaims = readStoredClaims()

export default createStore<State>({
  state: {
    token: localStorage.getItem('token') || null,
    username: storedClaims?.username || localStorage.getItem('username') || null,
    isLoggedIn: Boolean(storedClaims),
    claims: storedClaims
  },
  mutations: {
    setToken(state, token: string) {
      state.token = normalizeToken(token)
      state.claims = decodeAuthClaims(state.token)
      state.isLoggedIn = Boolean(state.claims && !isTokenExpired(state.claims))
      if (state.claims?.username) {
        state.username = state.claims.username
        localStorage.setItem('username', state.claims.username)
      }
    },
    setUsername(state, username: string) {
      state.username = username
    },
    setIsLoggedIn(state, isLoggedIn: boolean) {
      state.isLoggedIn = isLoggedIn
    },
    hydrateAuth(state) {
      const token = localStorage.getItem('token')
      const claims = decodeAuthClaims(token)
      if (!claims || isTokenExpired(claims)) {
        state.token = null
        state.username = null
        state.claims = null
        state.isLoggedIn = false
        clearAuthStorage()
        return
      }
      state.token = normalizeToken(token)
      state.username = claims.username || localStorage.getItem('username') || '用户'
      state.claims = claims
      state.isLoggedIn = true
    },
    logout(state) {
      state.token = null
      state.username = null
      state.claims = null
      state.isLoggedIn = false
      clearAuthStorage()
    }
  },
  actions: {
    logout({ commit }) {
      commit('logout')
    }
  },
  getters: {
    isAuthenticated: (state) => state.isLoggedIn,
    getUsername: (state) => state.username,
    getClaims: (state) => state.claims,
    can: (state) => (permission?: string) =>
      hasPermission(state.claims, permission)
  }
})
