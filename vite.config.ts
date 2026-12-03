import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { localLoginRedirect } from './scripts/local-login-origin.ts';
import { readFile } from 'node:fs/promises';
import { publicSourceModule } from './scripts/public-source.ts';

export default defineConfig({
  plugins: [{
    name:'land-power-public-source',enforce:'pre',
    async load(id){
      const [file,query='']=id.split('?');
      if(!file.replaceAll('\\','/').endsWith('/src/data/riverSourceRecords.ts'))return null;
      const safe=publicSourceModule(await readFile(file,'utf8'));
      return new URLSearchParams(query).has('raw')?'export default '+JSON.stringify(safe):safe;
    },
  },react(), {
    name: 'radiant-local-login-origin',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const location = localLoginRedirect(request.headers.host, request.method, request.url);
        if (!location) { next(); return; }
        response.writeHead(302, { Location: location, 'Cache-Control': 'no-store' });
        response.end();
      });
    },
  }],
  // Dedicated local ports; 5173 remains available for the separate Msol application.
  server: { host: '127.0.0.1', port: 5183, strictPort: true,
    fs:{deny:['.env','.env.*','**/.git/**','**/server-data/**','**/server/**','**/verification/**','**/*reference*/**']},
    proxy: { '/api': 'http://127.0.0.1:5283' } },
  preview: { host: '127.0.0.1', port: 4183, strictPort: true },
});
