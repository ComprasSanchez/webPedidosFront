// front/vite.config.js
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  server: {
    // Puerto fijo: el 5173 es del front de Compras (Keycloak y el BFF lo esperan ahí). Con strictPort falla en vez de saltar al siguiente.
    port: 5174,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://localhost:4002', // back de WebPedidosSuc (el 4000 es el back de Compras)
        changeOrigin: true,
      },
    },
  },
  plugins: [react()],
})
