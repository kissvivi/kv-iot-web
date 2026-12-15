import { defineConfig, loadEnv, ProxyOptions } from 'vite'

import AutoImport from 'unplugin-auto-import/vite'
import Components from 'unplugin-vue-components/vite'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'
import vue from '@vitejs/plugin-vue'

function createProxy(target: string, rewrite: (path: string) => string): ProxyOptions {
  return {
    target,
    changeOrigin: true,
    rewrite
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const authTarget = env.VITE_AUTH_PROXY_TARGET || 'http://localhost:8101'
  const deviceTarget = env.VITE_DEVICE_PROXY_TARGET || 'http://localhost:8100'
  const runtimeTarget = env.VITE_RUNTIME_PROXY_TARGET || 'http://localhost:8102'
  const agentTarget = env.VITE_AGENT_PROXY_TARGET || 'http://localhost:8103'

  return {
    plugins: [
      vue(),
      AutoImport({
        resolvers: [ElementPlusResolver()]
      }),
      Components({
        resolvers: [ElementPlusResolver()]
      })
    ],
    server: {
      host: true,
      proxy: {
        '/api/auth': createProxy(authTarget, (path) =>
          path.replace(/^\/api\/auth/, '')
        ),
        '/api/device': createProxy(deviceTarget, (path) =>
          path.replace(/^\/api\/device/, '')
        ),
        '/api/runtime': createProxy(runtimeTarget, (path) =>
          path.replace(/^\/api\/runtime/, '/runtime')
        ),
        '/api/open': createProxy(runtimeTarget, (path) =>
          path.replace(/^\/api\/open/, '/open')
        ),
        '/api/agent': createProxy(agentTarget, (path) =>
          path.replace(/^\/api\/agent/, '/api/v1')
        )
      }
    }
  }
})
