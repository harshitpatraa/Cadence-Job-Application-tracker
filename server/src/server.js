import app from './app.js';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import { startReminderJob } from './jobs/reminderJob.js';

async function start() {
  await connectDB();
  const server = app.listen(env.PORT, () => {
    console.log(`API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });

  const reminderTask = startReminderJob();

  const shutdown = (signal) => {
    console.log(`${signal} received, shutting down`);
    reminderTask?.stop();
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});
