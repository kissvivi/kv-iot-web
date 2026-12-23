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
import type { PwmCompileResult } from '../services/api/pwm'

export interface PwmArtifact {
  nonce: number
  documentType: 'asset_model' | 'scene_layout'
  provider: string
  model?: string
  summary: string
  source: string
  assumptions: string[]
  questions: string[]
  compile?: PwmCompileResult
  createdAt: number
}

export interface PwmCurrentDocument {
  documentType: 'asset_model' | 'scene_layout'
  document: Record<string, unknown>
  displayName?: string
}

export interface State {
  token: string | null
  username: string | null
  isLoggedIn: boolean
  claims: AuthClaims | null
  pwmArtifact: PwmArtifact | null
  pwmCurrentDocument: PwmCurrentDocument | null
}

const storedClaims = readStoredClaims()

export default createStore<State>({
  state: {
    token: localStorage.getItem('token') || null,
    username: storedClaims?.username || localStorage.getItem('username') || null,
    isLoggedIn: Boolean(storedClaims),
    claims: storedClaims,
    pwmArtifact: null,
    pwmCurrentDocument: null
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
    },
    setPwmArtifact(state, artifact: PwmArtifact) {
      state.pwmArtifact = artifact
    },
    clearPwmArtifact(state) {
      state.pwmArtifact = null
    },
    setPwmCurrentDocument(state, document: PwmCurrentDocument | null) {
      state.pwmCurrentDocument = document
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
    getPwmArtifact: (state) => state.pwmArtifact,
    getPwmCurrentDocument: (state) => state.pwmCurrentDocument,
    can: (state) => (permission?: string) =>
      hasPermission(state.claims, permission)
  }
})
