import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import type { ServerResponse } from 'node:http';

/**
 * When the API is down, the proxy's default reply is an empty text/plain 500.
 * The browser can't parse that, so the UI ends up showing the bare status line
 * ("Internal Server Error") instead of saying the backend is unreachable.
 * Answer with JSON the client can actually read.
 */
function explainProxyFailure(
  proxy: { on: (e: string, cb: (...a: any[]) => void) => void },
  apiTarget: string,
) {
  proxy.on('error', (err: NodeJS.ErrnoException, _req: unknown, res: ServerResponse) => {
    if (!res || typeof (res as ServerResponse).writeHead !== 'function') return; // websocket upgrade
    const body = JSON.stringify({
      error: `Cannot reach the newsroom API on ${apiTarget}. Start it with "npm run dev" in the backend folder, then try again.`,
      code: 'API_UNREACHABLE',
      detail: err.message,
    });
    if (!res.headersSent) {
      res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' });
    }
    res.end(body);
  });
}

export default defineConfig(({ mode }) => {
  const API_TARGET =
    process.env.VITE_API_URL || loadEnv(mode, process.cwd(), '').VITE_API_URL || 'http://localhost:4000';
  const configureProxy = (proxy: Parameters<typeof explainProxyFailure>[0]) =>
    explainProxyFailure(proxy, API_TARGET);

  return {
    plugins: [react()],
    server: {
      port: 5173,
      proxy: {
        '/api': { target: API_TARGET, changeOrigin: true, configure: configureProxy },
        '/uploads': { target: API_TARGET, changeOrigin: true, configure: configureProxy },
        '/robots.txt': { target: API_TARGET, changeOrigin: true, configure: configureProxy },
        '/sitemap.xml': { target: API_TARGET, changeOrigin: true, configure: configureProxy },
      },
    },
  };
});
