import bcrypt from 'bcryptjs';
import { pool } from '../src/db.js';

const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
const fullName = (process.env.BOOTSTRAP_ADMIN_NAME || 'Administrator SIBAS').trim();

try {
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Atur BOOTSTRAP_ADMIN_EMAIL yang valid di file .env.');
  }
  if (!password || password.length < 12) {
    throw new Error('Atur BOOTSTRAP_ADMIN_PASSWORD minimal 12 karakter di file .env.');
  }
  const [existing] = await pool.query('SELECT account_id FROM accounts WHERE email = ? LIMIT 1', [email]);
  if (existing.length) {
    throw new Error('Email admin sudah ada. Perintah bootstrap tidak mengubah akun yang ada.');
  }
  const passwordHash = await bcrypt.hash(password, 12);
  await pool.query(`
    INSERT INTO accounts (full_name, email, password_hash, role, account_status)
    VALUES (?, ?, ?, 'admin', 'active')
  `, [fullName, email, passwordHash]);
  console.log(`Akun admin berhasil dibuat untuk ${email}.`);
} catch (error) {
  console.error(`Bootstrap admin gagal: ${error.message}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
