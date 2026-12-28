import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    // files on /mnt/d don't send change events to WSL
    watch: { usePolling: true, interval: 500 },
    // send API and media requests to Flask
    proxy: {
      '/api': 'http://127.0.0.1:5000',
      '/media': 'http://127.0.0.1:5000',
    },
  },
})