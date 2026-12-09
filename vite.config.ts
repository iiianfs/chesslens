import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // relative asset paths, so the build works at a domain root and under a sub-path (e.g. GitHub Pages)
  base: './',
  plugins: [react()],
})
