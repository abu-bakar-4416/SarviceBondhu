import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/scheduler/')) {
              return 'vendor-react';
            }
            if (id.includes('@supabase')) {
              return 'vendor-supabase';
            }
            if (id.includes('lucide-react')) {
              return 'vendor-icons';
            }
          }
          if (id.includes('/src/i18n/locales/')) {
            return 'locales';
          }
        },
      },
    },
  },
  server: {
    watch: {
      usePolling: true,
      interval: 300,
      ignored: ['**/supabase/**', '**/dist/**', '**/docs/**', '**/tests/**'],
    },
  },
})
