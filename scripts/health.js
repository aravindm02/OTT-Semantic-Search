import { closeMongo } from '../src/clients/mongo.js';
import { healthReport } from '../src/modules/health/health.js';

const report = await healthReport();
console.log(JSON.stringify(report, null, 2));
await closeMongo().catch(() => {});
process.exit(report.ok ? 0 : 1);
