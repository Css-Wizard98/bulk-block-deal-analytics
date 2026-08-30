import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // Dev-time proxy so the app can call the relative `/api` base URL
      // from the OpenAPI contract's `servers[0].url` regardless of
      // whether it's pointed at the hand-rolled mock server
      // (mock-server/server.ts, `npm run mock-server`) or, once ready,
      // Agent 2's real API. Override the target via MOCK_API_PORT / a
      // real API port as needed.
      '/api': {
        target: `http://127.0.0.1:${process.env.VITE_PROXY_API_PORT ?? 4100}`,
        changeOrigin: true,
      },
    },
  },
})
