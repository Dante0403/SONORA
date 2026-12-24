import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// CSP is added to builds only; Vite's dev reload needs inline scripts.
const csp = { name:'csp', apply:'build', transformIndexHtml:()=>[{tag:'meta',attrs:{'http-equiv':'Content-Security-Policy',content:"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: track:; media-src 'self' blob: track:; connect-src 'self' https://lrclib.net"},injectTo:'head-prepend'}] };
export default defineConfig({ base:'./', plugins:[react(),csp] });
