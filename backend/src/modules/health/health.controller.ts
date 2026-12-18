import type { Request, Response } from 'express';
import { checkDatabaseHealth } from '../../database/index.js';

export async function getHealth(_req: Request, res: Response): Promise<void> {
  const dbHealthy = await checkDatabaseHealth();
  const statusCode = dbHealthy ? 200 : 503;

  res.status(statusCode).json({
    status: dbHealthy ? 'ok' : 'degraded',
    service: 'buildflow-api',
    database: dbHealthy ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
  });
}
