import 'dotenv/config';
import express from 'express';
import path from 'path';
import { apiErrorHandler } from './server/middleware/errorHandler.ts';
import { analysisRouter } from './server/routes/analysis.ts';
import { complaintsRouter } from './server/routes/complaints.ts';
import { dashboardRouter } from './server/routes/dashboard.ts';
import { healthRouter } from './server/routes/health.ts';
import { reportsRouter } from './server/routes/reports.ts';
import { stationsRouter } from './server/routes/stations.ts';

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT || 3000);
  const isProduction = process.env.NODE_ENV === 'production';

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Strict JSON body limit for metadata/complaint endpoints (images use multipart multer with 8 MB cap)
  app.use(express.json({ limit: '64kb' }));

  // API routes
  app.use('/api/health', healthRouter);
  app.use('/api/stations', stationsRouter);
  app.use('/api/analyze-image', analysisRouter);
  app.use('/api/reports', reportsRouter);
  app.use('/api/reports', complaintsRouter);
  app.use('/api/dashboard', dashboardRouter);

  // Unknown API endpoints return structured JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.', code: 'NOT_FOUND' });
  });

  app.use(apiErrorHandler);

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`PathAudit server listening on http://0.0.0.0:${port} (${isProduction ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PathAudit server:', err instanceof Error ? err.message : err);
  process.exit(1);
});
