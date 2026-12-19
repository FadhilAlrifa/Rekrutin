import process from 'node:process';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import babel from '@rolldown/plugin-babel';
import { defineConfig, loadEnv } from 'vite';
import { processAiStockInRequest } from './api/ai-stock-in.js';

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 18 * 1024 * 1024) {
        reject(new Error('Ukuran file terlalu besar (maks. 12 MB).'));
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Format body JSON tidak valid.'));
      }
    });
    req.on('error', reject);
  });
}

function stockoAiDevApiPlugin(apiKey) {
  return {
    name: 'stocko-ai-stock-in-dev-api',
    configureServer(server) {
      server.middlewares.use('/api/ai-stock-in', async (req, res, next) => {
        if (req.method !== 'POST') {
          if (req.method === 'OPTIONS') {
            res.statusCode = 204;
            res.end();
            return;
          }
          next();
          return;
        }
        try {
          const body = await readJsonBody(req);
          const result = await processAiStockInRequest(body, apiKey);
          res.statusCode = result.status;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify(result.payload));
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(
            JSON.stringify({
              ok: false,
              code: 'DEV_API_ERROR',
              error: err?.message || 'Gagal memproses permintaan AI lokal.'
            })
          );
        }
      });
    }
  };
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [
      react(),
      babel({ presets: [reactCompilerPreset()] }),
      stockoAiDevApiPlugin(env.GEMINI_API_KEY || '')
    ]
  };
});
