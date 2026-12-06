import jwt from 'jsonwebtoken';
import { pool } from '../db.js';
import { config } from '../config.js';

const COOKIE_NAME = 'sibas_session';

export function createSessionToken(account) {
  if (!config.jwtSecret || config.jwtSecret.length < 32) {
    const error = new Error('JWT_SECRET harus diatur dengan minimal 32 karakter.');
    error.status = 500;
    throw error;
  }
  return jwt.sign({ sub: account.account_id }, config.jwtSecret, { expiresIn: '8h' });
}

export function setSessionCookie(response, token) {
  response.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: 'strict',
    path: '/',
    maxAge: 8 * 60 * 60 * 1000
  });
}

export function clearSessionCookie(response) {
  response.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: 'strict',
    path: '/'
  });
}

export async function requireAuth(request, response, next) {
  const token = request.cookies?.[COOKIE_NAME];
  if (!token) {
    return response.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
  }
  if (!config.jwtSecret || config.jwtSecret.length < 32) {
    return response.status(500).json({ error: 'JWT_SECRET belum dikonfigurasi dengan aman.' });
  }

  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const [rows] = await pool.query(`
      SELECT account_id, full_name, email, phone_number, role, account_status, bank_id, customer_id
      FROM accounts
      WHERE account_id = ?
      LIMIT 1
    `, [payload.sub]);
    const account = rows[0];
    if (!account || account.account_status !== 'active') {
      clearSessionCookie(response);
      return response.status(401).json({ error: 'Akun tidak aktif atau sesi sudah berakhir.' });
    }

    request.account = {
      ...account,
      account_id: Number(account.account_id),
      bank_id: account.bank_id === null ? null : Number(account.bank_id),
      customer_id: account.customer_id === null ? null : Number(account.customer_id)
    };
    return next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      clearSessionCookie(response);
      return response.status(401).json({ error: 'Sesi tidak valid atau telah berakhir.' });
    }
    return next(error);
  }
}

export function requireRole(...roles) {
  return (request, response, next) => {
    if (!request.account || !roles.includes(request.account.role)) {
      return response.status(403).json({ error: 'Anda tidak memiliki izin untuk tindakan ini.' });
    }
    return next();
  };
}

export function requireAssignedBank(request, bankId) {
  if (request.account.role === 'admin') return;
  if (request.account.role !== 'operator' || request.account.bank_id !== Number(bankId)) {
    const error = new Error('Akses hanya tersedia untuk bank sampah yang ditugaskan.');
    error.status = 403;
    throw error;
  }
}

export function getCookieName() {
  return COOKIE_NAME;
}
