import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { config } from '../config.js';
import { pool } from '../db.js';
import {
  clearSessionCookie,
  createSessionToken,
  requireAuth,
  setSessionCookie
} from '../middleware/auth.js';

export const authRouter = Router();

const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Terlalu banyak percobaan. Coba lagi beberapa saat.' }
});
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('not-a-real-sibas-password', 12);

function authUnavailable(response) {
  if (config.jwtSecret.length >= 32) return false;
  response.status(503).json({
    error: 'Pendaftaran dan login belum tersedia: JWT_SECRET di backend/.env harus berisi minimal 32 karakter. Setelah mengaturnya, mulai ulang API.'
  });
  return true;
}

function publicAccount(account) {
  return {
    id: Number(account.account_id),
    name: account.full_name,
    email: account.email,
    phoneNumber: account.phone_number,
    role: account.role,
    bankId: account.bank_id === null ? null : Number(account.bank_id),
    customerId: account.customer_id === null ? null : Number(account.customer_id)
  };
}

function validateCredentials(email, password) {
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return 'Alamat email tidak valid.';
  }
  if (typeof password !== 'string' || password.length < 10 || password.length > 200) {
    return 'Kata sandi harus terdiri dari 10 sampai 200 karakter.';
  }
  return null;
}

authRouter.post('/register', authRateLimit, async (request, response, next) => {
  const { fullName, email, password, phoneNumber, district, kelurahan } = request.body || {};
  const homeBankId = request.body?.homeBankId ? Number(request.body.homeBankId) : null;
  const credentialError = validateCredentials(email, password);
  if (credentialError) return response.status(400).json({ error: credentialError });
  if (typeof fullName !== 'string' || fullName.trim().length < 2 || fullName.trim().length > 100) {
    return response.status(400).json({ error: 'Nama lengkap wajib diisi (2–100 karakter).' });
  }
  if (phoneNumber !== undefined && phoneNumber !== null && (typeof phoneNumber !== 'string' || phoneNumber.length > 25)) {
    return response.status(400).json({ error: 'Nomor telepon tidak valid.' });
  }
  if (district !== undefined && district !== null && (typeof district !== 'string' || district.length > 80)) {
    return response.status(400).json({ error: 'Nama kecamatan tidak valid.' });
  }
  if (kelurahan !== undefined && kelurahan !== null && (typeof kelurahan !== 'string' || kelurahan.length > 80)) {
    return response.status(400).json({ error: 'Nama kelurahan tidak valid.' });
  }
  if (homeBankId !== null && (!Number.isInteger(homeBankId) || homeBankId <= 0)) {
    return response.status(400).json({ error: 'Bank sampah pilihan tidak valid.' });
  }
  if (authUnavailable(response)) return;

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const normalizedEmail = email.trim().toLowerCase();
    const [existing] = await connection.query('SELECT account_id FROM accounts WHERE email = ? LIMIT 1', [normalizedEmail]);
    if (existing.length) {
      await connection.rollback();
      return response.status(409).json({ error: 'Email sudah terdaftar.' });
    }
    if (homeBankId !== null) {
      const [banks] = await connection.query(`
        SELECT bank_id FROM waste_banks
        WHERE bank_id = ? AND operational_status = 'aktif'
        LIMIT 1
      `, [homeBankId]);
      if (!banks.length) {
        await connection.rollback();
        return response.status(400).json({ error: 'Bank sampah tidak ditemukan atau tidak aktif.' });
      }
    }

    const customerNumber = `SBS-${randomBytes(5).toString('hex').toUpperCase()}`;
    const [customerResult] = await connection.query(`
      INSERT INTO customers (customer_number, full_name, phone_number, district, kelurahan, home_bank_id)
      VALUES (?, ?, ?, ?, ?, ?)
    `, [
      customerNumber,
      fullName.trim(),
      phoneNumber?.trim() || null,
      district?.trim() || null,
      kelurahan?.trim() || null,
      homeBankId
    ]);
    const passwordHash = await bcrypt.hash(password, 12);
    const [accountResult] = await connection.query(`
      INSERT INTO accounts (full_name, email, password_hash, phone_number, role, customer_id)
      VALUES (?, ?, ?, ?, 'customer', ?)
    `, [fullName.trim(), normalizedEmail, passwordHash, phoneNumber?.trim() || null, customerResult.insertId]);
    const account = {
      account_id: accountResult.insertId,
      full_name: fullName.trim(),
      email: normalizedEmail,
      phone_number: phoneNumber?.trim() || null,
      role: 'customer',
      bank_id: null,
      customer_id: customerResult.insertId
    };
    const sessionToken = createSessionToken(account);
    await connection.commit();
    setSessionCookie(response, sessionToken);
    response.status(201).json({ account: publicAccount(account) });
  } catch (error) {
    await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') {
      return response.status(409).json({ error: 'Email atau nomor nasabah sudah digunakan.' });
    }
    return next(error);
  } finally {
    connection.release();
  }
});

authRouter.post('/login', authRateLimit, async (request, response, next) => {
  const { email, password } = request.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    return response.status(400).json({ error: 'Email dan kata sandi wajib diisi.' });
  }
  if (authUnavailable(response)) return;

  try {
    const [rows] = await pool.query(`
      SELECT account_id, full_name, email, password_hash, phone_number, role, account_status, bank_id, customer_id
      FROM accounts
      WHERE email = ?
      LIMIT 1
    `, [email.trim().toLowerCase()]);
    const account = rows[0];
    const hash = account?.password_hash || DUMMY_PASSWORD_HASH;
    const passwordMatches = await bcrypt.compare(password, hash);
    if (!account || !passwordMatches || account.account_status !== 'active') {
      return response.status(401).json({ error: 'Email atau kata sandi salah, atau akun tidak aktif.' });
    }
    setSessionCookie(response, createSessionToken(account));
    response.json({ account: publicAccount(account) });
  } catch (error) {
    return next(error);
  }
});

authRouter.post('/logout', (_request, response) => {
  clearSessionCookie(response);
  response.status(204).end();
});

authRouter.get('/me', requireAuth, (request, response) => {
  response.json({ account: publicAccount(request.account) });
});
