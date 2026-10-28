import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react()],
  server: {
    host:'127.0.0.1',allowedHosts:['localhost','127.0.0.1'],
    hmr:{host:'127.0.0.1',port:Number(process.env.PORT??4310)+20000},
    fs:{strict:true,allow:[import.meta.dirname],deny:['**/.env*','**/data/**','**/matirials/**','**/materials/**','**/apps/server/**','**/content/practice.json','**/.git/**']},
  },
  build: { outDir: 'dist/web', rollupOptions: { output: { manualChunks: { charts: ['recharts'], react: ['react','react-dom','react-router-dom'] } } } },
});
