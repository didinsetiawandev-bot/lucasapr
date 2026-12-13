import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Hasil build ditaruh di ../tools/pdf agar disajikan statis oleh Vercel
// di https://lucasapr.vercel.app/tools/pdf/
export default defineConfig({
  base: '/tools/pdf/',
  plugins: [react()],
  build: { outDir: '../tools/pdf', emptyOutDir: true },
})
