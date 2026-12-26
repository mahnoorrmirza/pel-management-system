import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

function isPlaceholderApiUrl(rawUrl: string): boolean {
  try {
    return new URL(rawUrl).hostname.toLowerCase() === 'api.example.com'
  } catch {
    return false
  }
}

function resolveApiBaseUrl(mode: string): string {
  const processUrl = (process.env.VITE_API_BASE_URL ?? '').trim()
  const hasProcessOverride = Object.prototype.hasOwnProperty.call(process.env, 'VITE_API_BASE_URL')
  const savedProcessUrl = process.env.VITE_API_BASE_URL
  let fileEnv: Record<string, string>
  try {
    delete process.env.VITE_API_BASE_URL
    fileEnv = loadEnv(mode, process.cwd(), 'VITE_')
  } finally {
    if (hasProcessOverride) {
      process.env.VITE_API_BASE_URL = savedProcessUrl
    } else {
      delete process.env.VITE_API_BASE_URL
    }
  }
  const fileUrl = (fileEnv.VITE_API_BASE_URL ?? '').trim()

  if (processUrl && !isPlaceholderApiUrl(processUrl)) {
    return processUrl
  }
  if (fileUrl && !isPlaceholderApiUrl(fileUrl)) {
    return fileUrl
  }
  return ''
}

function validateProdApiConfig(mode: string, apiBaseUrl: string): Plugin {
  return {
    name: 'pel-validate-prod-api-config',
    buildStart() {
      if (mode !== 'production') return
      if (!apiBaseUrl) {
        this.warn(
          '[PEL] Production build is missing VITE_API_BASE_URL. Runtime API requests will fail with a configuration error until VITE_API_BASE_URL is set to a valid http(s) URL.',
        )
        return
      }
      let parsed: URL
      try {
        parsed = new URL(apiBaseUrl)
      } catch {
        this.error('[PEL] VITE_API_BASE_URL must be a valid URL in production builds.')
        return
      }
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        this.error('[PEL] VITE_API_BASE_URL must use http:// or https:// in production builds.')
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const apiBaseUrl = resolveApiBaseUrl(mode)
  return {
    define: {
      'import.meta.env.VITE_API_BASE_URL': JSON.stringify(apiBaseUrl),
    },
    plugins: [react(), validateProdApiConfig(mode, apiBaseUrl)],
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true,
    },
  }
})
