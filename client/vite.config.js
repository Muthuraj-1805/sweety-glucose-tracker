import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
const proxy = { '/api': { target: process.env.API_PROXY_TARGET ?? 'http://backend:5000', changeOrigin: false } };
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { host:'0.0.0.0', port:5173, strictPort:true, allowedHosts:['frontend'], proxy, watch:{ usePolling:true } },
  preview: { host:'0.0.0.0', port:4173, strictPort:true, allowedHosts:['frontend'], proxy },
  build: { rollupOptions: { output: { manualChunks(id) {
    if (!id.includes('/node_modules/')) return;
    if (/\/node_modules\/(three|@react-three|react-reconciler|zustand|its-fine|react-use-measure|suspend-react|react-merge-refs)\//.test(id)) return 'scene-vendor';
    if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react-vendor';
    if (/\/node_modules\/(motion|framer-motion|motion-dom|motion-utils)\//.test(id)) return 'motion-vendor';
    if (/\/node_modules\/lucide-react\//.test(id)) return 'icons';
    return 'chart-vendor';
  } } } },
  test: { environment:'jsdom', setupFiles:['./src/test-setup.js'], include:['src/**/*.test.{js,jsx}'], restoreMocks:true, maxWorkers:1, fileParallelism:false, testTimeout:15000 },
});
