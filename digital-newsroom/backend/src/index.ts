import 'dotenv/config';
import { createApp } from './app';
import { startScheduler } from './services/scheduler';
import { preflight, reportPreflight } from './lib/preflight';

const port = Number(process.env.PORT || 4000);
const app = createApp();

const server = app.listen(port, async () => {
  const problem = await preflight();
  reportPreflight(problem, port);
  // Running the publishing queue against a broken database would only log noise.
  if (!problem) startScheduler();
});

server.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n  Port ${port} is already in use.`);
    console.error(`  Stop whatever is on it, or set PORT in backend/.env.\n`);
    process.exit(1);
  }
  throw err;
});
