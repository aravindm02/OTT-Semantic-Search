import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { config } from './config.js';
import cmsRoutes from './modules/cms/cms.routes.js';
import { healthReport } from './modules/health/health.js';
import searchRoutes from './modules/search/search.routes.js';
import posterRoutes from './modules/posters/poster.routes.js';

const app = express();
const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');

// The demo page uses one inline script; relax CSP for this local POC only.
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(express.json({ limit: '100kb' }));
app.use(express.static(publicDir));

app.get('/api/v1/health', async (_req, res) => {
	const report = await healthReport();
	res.status(report.ok ? 200 : 503).json(report);
});
app.use('/api/v1/ai', searchRoutes);
app.use('/api/v1/cms', cmsRoutes);
app.use('/api/v1/posters', posterRoutes);

app.listen(config.port, () => {
	console.log(`ott-semantic-search-poc on http://localhost:${config.port}  (model=${config.ollama.model})`);
});
