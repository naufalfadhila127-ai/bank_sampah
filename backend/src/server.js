import { app } from './app.js';
import { config } from './config.js';
import { pool } from './db.js';

try {
  await pool.query('SELECT 1');
  const server = app.listen(config.port, () => {
    console.log(`SIBAS API berjalan di http://localhost:${config.port}`);
  });

  const shutdown = () => {
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
} catch (error) {
  console.error('Gagal terhubung ke MySQL. Periksa konfigurasi DB dan pastikan skema awal sudah diimpor.', error);
  process.exitCode = 1;
  await pool.end();
}
