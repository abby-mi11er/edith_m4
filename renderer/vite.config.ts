import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
    plugins: [react()],
    server: {
        port: 5173,
        proxy: {
            '/api': {
                target: 'http://127.0.0.1:8014',
                changeOrigin: true
            },
            '/chat': {
                target: 'http://127.0.0.1:8014',
                changeOrigin: true
            },
            '/index': {
                target: 'http://127.0.0.1:8014',
                changeOrigin: true
            },
            '/status': {
                target: 'http://127.0.0.1:8014',
                changeOrigin: true
            },
            '/v1': {
                target: 'http://127.0.0.1:8014',
                changeOrigin: true
            }
        }
    },
    build: {
        outDir: 'dist',
        emptyOutDir: true,
        rollupOptions: {
            output: {
                manualChunks(id) {
                    // §LAUNCH: Vendor chunks — split heavy libs out of main bundle
                    if (id.includes('node_modules/react-dom')) return 'vendor-react';
                    if (id.includes('node_modules/react/')) return 'vendor-react';
                    if (id.includes('node_modules/react-markdown') ||
                        id.includes('node_modules/remark-') ||
                        id.includes('node_modules/rehype-') ||
                        id.includes('node_modules/unified') ||
                        id.includes('node_modules/mdast-') ||
                        id.includes('node_modules/hast-') ||
                        id.includes('node_modules/micromark')) return 'vendor-markdown';
                    if (id.includes('node_modules/katex')) return 'vendor-katex';
                    if (id.includes('node_modules/flexlayout-react')) return 'vendor-flexlayout';
                    if (id.includes('node_modules/dompurify')) return 'vendor-dompurify';
                    if (id.includes('node_modules/@xyflow')) return 'vendor-xyflow';
                    if (id.includes('node_modules/zustand')) return 'vendor-zustand';
                    // §LAUNCH: Panel chunk — all 30 panels load together after initial render
                    if (id.includes('/panels/')) return 'panels';
                }
            }
        }
    }
})
