import cors from 'cors';
import cookieParser from 'cookie-parser';
import express from 'express';
import { config } from './config.js';
import { router } from './routes.js';
import { authRouter } from './routes/auth.js';
import { operationsRouter } from './routes/operations.js';
import { contentRouter } from './routes/content.js';

export const app = express();

app.use(cors({ origin: config.corsOrigin, credentials: true }));
app.use(cookieParser());
app.use(express.json({ limit: '100kb' }));
app.use('/api', router);
app.use('/api/auth', authRouter);
app.use('/api', operationsRouter);
app.use('/api', contentRouter);

app.use((_request, response) => {
  response.status(404).json({ error: 'Endpoint tidak ditemukan.' });
});

app.use((error, _request, response, _next) => {
  const status = Number.isInteger(error.status) ? error.status : 500;
  if (status >= 500) {
    console.error(error);
  }
  response.status(status).json({
    error: status >= 500 ? 'Terjadi kesalahan pada server.' : error.message
  });
});
