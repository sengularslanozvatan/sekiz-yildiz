import { defineConfig } from 'vite';

// Yayın adresi GitHub Pages'te /<depo adı>/ altındadır; önizlemeler /<depo adı>/onizleme/<dal>/ altında.
// Yayın akışı (.github/workflows/yayinla.yml) BASE değişkenini verir. Yerelde kökten açılır.
export default defineConfig(({ command }) => ({
  base: process.env.BASE || (command === 'build' ? '/sekiz-yildiz/' : '/'),
  server: { host: '127.0.0.1', port: 5173 },
  build: { target: 'es2020', chunkSizeWarningLimit: 1200 },
}));
