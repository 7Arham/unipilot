import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { createApiRouter } from './src/server/app.ts';
import { initializePersistence } from './src/server/db.ts';

const PORT = Number(process.env.PORT ?? 3000);

async function startServer() {
  const persistence = await initializePersistence();
  const app = express();

  app.use('/api', createApiRouter());

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`UniPilot running at http://localhost:${PORT} [storage: ${persistence.mode}]`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start UniPilot server:', err);
  process.exit(1);
});
