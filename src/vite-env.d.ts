/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string
  readonly VITE_BACKEND_TARGET?: string
  readonly VITE_ALLOW_API_OVERRIDE?: string
  readonly VITE_MIDTRANS_CLIENT_KEY?: string
  readonly VITE_MIDTRANS_IS_PRODUCTION?: string
  readonly VITE_SERVICE_FEE?: string
  readonly VITE_TAX_RATE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<{}, {}, any>
  export default component
}
