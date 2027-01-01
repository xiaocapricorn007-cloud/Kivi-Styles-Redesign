import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  base: './', // relative, so the build also works in a sub-folder such as GitHub Pages
  plugins: [react()],
})
