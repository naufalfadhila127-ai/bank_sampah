import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import ExcelJS from 'exceljs';
import rateLimit from 'express-rate-limit';
import PDFDocument from 'pdfkit';
import { config } from '../config.js';
import { pool } from '../db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { buildReport } from '../services/reports.js';

export const contentRouter = Router();
const VISITOR_COOKIE = 'sibas_visitor';
const VISITOR_COOKIE_MAX_AGE = 365 * 24 * 60 * 60 * 1000;
const engagementRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Terlalu banyak interaksi artikel. Coba kembali beberapa saat lagi.' }
});

const asyncRoute = (handler) => (request, response, next) => {
  Promise.resolve(handler(request, response, next)).catch(next);
};

function routeError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function cleanText(value, label, min, max) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) {
    throw routeError(400, `${label} wajib diisi (${min}–${max} karakter).`);
  }
  return value.trim();
}

function slugify(value) {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 180);
}

function parseBankId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw routeError(400, 'Bank sampah tidak valid.');
  return id;
}

function getVisitorHash(request, response) {
  let token = request.cookies?.[VISITOR_COOKIE];
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) {
    token = randomBytes(32).toString('hex');
    response.cookie(VISITOR_COOKIE, token, {
      httpOnly: true,
      secure: config.cookieSecure,
      sameSite: 'strict',
      path: '/',
      maxAge: VISITOR_COOKIE_MAX_AGE
    });
  }
  return createHash('sha256').update(token).digest();
}

function validArticleId(value) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) throw routeError(400, 'Nomor artikel tidak valid.');
  return id;
}

function mapPublicArticle(row) {
  return {
    ...row,
    id: Number(row.id),
    likes: Number(row.likes),
    liked: Boolean(row.liked),
    saved: Boolean(row.saved)
  };
}

async function getPublicArticles(visitorHash, { articleId = null, savedOnly = false } = {}) {
  const clauses = ['article.is_published = 1'];
  const params = [visitorHash, visitorHash];
  if (articleId !== null) {
    clauses.push('article.article_id = ?');
    params.push(articleId);
  }
  if (savedOnly) {
    clauses.push(`EXISTS (
      SELECT 1 FROM article_engagements saved_filter
      WHERE saved_filter.article_id = article.article_id
        AND saved_filter.visitor_hash = ? AND saved_filter.action = 'save'
    )`);
    params.push(visitorHash);
  }

  const [rows] = await pool.query(`
    SELECT article.article_id AS id, article.title, article.slug,
      article.category, article.summary, article.content,
      article.updated_at AS updatedAt,
      (SELECT COUNT(*) FROM article_engagements likes
        WHERE likes.article_id = article.article_id AND likes.action = 'like') AS likes,
      EXISTS (SELECT 1 FROM article_engagements own_like
        WHERE own_like.article_id = article.article_id
          AND own_like.visitor_hash = ? AND own_like.action = 'like') AS liked,
      EXISTS (SELECT 1 FROM article_engagements own_save
        WHERE own_save.article_id = article.article_id
          AND own_save.visitor_hash = ? AND own_save.action = 'save') AS saved
    FROM education_articles article
    WHERE ${clauses.join(' AND ')}
    ORDER BY article.updated_at DESC
    LIMIT 100
  `, params);
  return rows.map(mapPublicArticle);
}

async function requirePublishedArticle(articleId) {
  const [rows] = await pool.query(`
    SELECT article_id FROM education_articles
    WHERE article_id = ? AND is_published = 1
    LIMIT 1
  `, [articleId]);
  if (!rows.length) throw routeError(404, 'Artikel tidak ditemukan.');
}

async function updateArticleEngagement(request, response, action, enabled) {
  const articleId = validArticleId(request.params.articleId);
  const visitorHash = getVisitorHash(request, response);
  await requirePublishedArticle(articleId);
  if (enabled) {
    await pool.query(`
      INSERT IGNORE INTO article_engagements (article_id, visitor_hash, action)
      VALUES (?, ?, ?)
    `, [articleId, visitorHash, action]);
  } else {
    await pool.query(`
      DELETE FROM article_engagements
      WHERE article_id = ? AND visitor_hash = ? AND action = ?
    `, [articleId, visitorHash, action]);
  }
  const [article] = await getPublicArticles(visitorHash, { articleId });
  response.json(article);
}

contentRouter.get('/articles/saved', asyncRoute(async (request, response) => {
  const visitorHash = getVisitorHash(request, response);
  response.json(await getPublicArticles(visitorHash, { savedOnly: true }));
}));

contentRouter.get('/articles', asyncRoute(async (request, response) => {
  const visitorHash = getVisitorHash(request, response);
  response.json(await getPublicArticles(visitorHash));
}));

contentRouter.get('/articles/:slug', asyncRoute(async (request, response) => {
  const visitorHash = getVisitorHash(request, response);
  const [rows] = await pool.query(`
    SELECT article_id AS id
    FROM education_articles
    WHERE slug = ? AND is_published = 1
    LIMIT 1
  `, [request.params.slug]);
  if (!rows.length) throw routeError(404, 'Artikel tidak ditemukan.');
  const [article] = await getPublicArticles(visitorHash, { articleId: Number(rows[0].id) });
  response.json(article);
}));

contentRouter.put('/articles/:articleId/like', engagementRateLimit, asyncRoute(async (request, response) => {
  await updateArticleEngagement(request, response, 'like', true);
}));

contentRouter.delete('/articles/:articleId/like', engagementRateLimit, asyncRoute(async (request, response) => {
  await updateArticleEngagement(request, response, 'like', false);
}));

contentRouter.put('/articles/:articleId/save', engagementRateLimit, asyncRoute(async (request, response) => {
  await updateArticleEngagement(request, response, 'save', true);
}));

contentRouter.delete('/articles/:articleId/save', engagementRateLimit, asyncRoute(async (request, response) => {
  await updateArticleEngagement(request, response, 'save', false);
}));

contentRouter.get('/admin/categories', requireAuth, requireRole('admin'), asyncRoute(async (_request, response) => {
  const [rows] = await pool.query(`
    SELECT category_code AS code, display_name AS name, description, unit,
      acceptance_rules AS acceptanceRules, is_active AS isActive
    FROM waste_categories
    ORDER BY display_name
  `);
  response.json(rows.map((row) => ({ ...row, isActive: Boolean(row.isActive) })));
}));

contentRouter.put('/admin/categories/:code', requireAuth, requireRole('admin'), asyncRoute(async (request, response) => {
  const name = cleanText(request.body?.name, 'Nama kategori', 2, 80);
  const description = typeof request.body?.description === 'string' ? request.body.description.trim().slice(0, 2000) : '';
  const acceptanceRules = typeof request.body?.acceptanceRules === 'string' ? request.body.acceptanceRules.trim().slice(0, 2000) : '';
  const unit = request.body?.unit;
  if (!['kg', 'liter', 'pcs'].includes(unit)) throw routeError(400, 'Satuan kategori tidak dikenal.');
  const isActive = request.body?.isActive !== false;
  const [result] = await pool.query(`
    UPDATE waste_categories
    SET display_name = ?, description = ?, acceptance_rules = ?, unit = ?, is_active = ?
    WHERE category_code = ?
  `, [name, description || null, acceptanceRules || null, unit, isActive ? 1 : 0, request.params.code]);
  if (!result.affectedRows) throw routeError(404, 'Kategori tidak ditemukan.');
  response.json({ code: request.params.code, name, unit, isActive });
}));

contentRouter.get('/admin/articles', requireAuth, requireRole('admin'), asyncRoute(async (_request, response) => {
  const [rows] = await pool.query(`
    SELECT article_id AS id, title, slug, category, summary, content,
      is_published AS isPublished, updated_at AS updatedAt
    FROM education_articles ORDER BY updated_at DESC
  `);
  response.json(rows.map((row) => ({ ...row, id: Number(row.id), isPublished: Boolean(row.isPublished) })));
}));

contentRouter.post('/admin/articles', requireAuth, requireRole('admin'), asyncRoute(async (request, response) => {
  const title = cleanText(request.body?.title, 'Judul artikel', 4, 180);
  const summary = cleanText(request.body?.summary, 'Ringkasan artikel', 10, 500);
  const content = cleanText(request.body?.content, 'Konten artikel', 20, 50000);
  const category = typeof request.body?.category === 'string' ? request.body.category.trim().slice(0, 60) || 'Edukasi' : 'Edukasi';
  const slug = slugify(title);
  if (!slug) throw routeError(400, 'Judul tidak dapat digunakan sebagai alamat artikel.');
  try {
    const [result] = await pool.query(`
      INSERT INTO education_articles
        (title, slug, category, summary, content, is_published, author_account_id)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `, [title, slug, category, summary, content, request.body.isPublished ? 1 : 0, request.account.account_id]);
    response.status(201).json({ id: Number(result.insertId), title, slug, category, summary, isPublished: Boolean(request.body.isPublished) });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') throw routeError(409, 'Artikel dengan alamat serupa sudah ada.');
    throw error;
  }
}));

contentRouter.put('/admin/articles/:id', requireAuth, requireRole('admin'), asyncRoute(async (request, response) => {
  const id = Number(request.params.id);
  if (!Number.isInteger(id) || id <= 0) throw routeError(400, 'Nomor artikel tidak valid.');
  const title = cleanText(request.body?.title, 'Judul artikel', 4, 180);
  const summary = cleanText(request.body?.summary, 'Ringkasan artikel', 10, 500);
  const content = cleanText(request.body?.content, 'Konten artikel', 20, 50000);
  const category = typeof request.body?.category === 'string' ? request.body.category.trim().slice(0, 60) || 'Edukasi' : 'Edukasi';
  const slug = slugify(title);
  try {
    const [result] = await pool.query(`
      UPDATE education_articles SET title = ?, slug = ?, category = ?, summary = ?,
        content = ?, is_published = ? WHERE article_id = ?
    `, [title, slug, category, summary, content, request.body.isPublished ? 1 : 0, id]);
    if (!result.affectedRows) throw routeError(404, 'Artikel tidak ditemukan.');
    response.json({ id, title, slug, category, isPublished: Boolean(request.body.isPublished) });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') throw routeError(409, 'Artikel dengan alamat serupa sudah ada.');
    throw error;
  }
}));

contentRouter.delete('/admin/articles/:id', requireAuth, requireRole('admin'), asyncRoute(async (request, response) => {
  const id = Number(request.params.id);
  if (!Number.isInteger(id) || id <= 0) throw routeError(400, 'Nomor artikel tidak valid.');
  const [result] = await pool.query('DELETE FROM education_articles WHERE article_id = ?', [id]);
  if (!result.affectedRows) throw routeError(404, 'Artikel tidak ditemukan.');
  response.status(204).end();
}));

contentRouter.get('/admin/accounts', requireAuth, requireRole('admin'), asyncRoute(async (request, response) => {
  const [rows] = await pool.query(`
    SELECT account_id AS id, full_name AS fullName, email, phone_number AS phoneNumber,
      role, account_status AS status, bank_id AS bankId, customer_id AS customerId,
      created_at AS createdAt
    FROM accounts ORDER BY created_at DESC LIMIT 500
  `);
  response.json(rows.map((row) => ({
    ...row,
    id: Number(row.id),
    bankId: row.bankId === null ? null : Number(row.bankId),
    customerId: row.customerId === null ? null : Number(row.customerId)
  })));
}));

contentRouter.post('/admin/operators', requireAuth, requireRole('admin'), asyncRoute(async (request, response) => {
  const fullName = cleanText(request.body?.fullName, 'Nama pengelola', 2, 100);
  const email = cleanText(request.body?.email, 'Email', 5, 190).toLowerCase();
  const password = request.body?.password;
  const bankId = parseBankId(request.body?.bankId);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw routeError(400, 'Alamat email tidak valid.');
  if (typeof password !== 'string' || password.length < 12 || password.length > 200) {
    throw routeError(400, 'Kata sandi pengelola minimal 12 karakter.');
  }
  const [banks] = await pool.query('SELECT bank_id FROM waste_banks WHERE bank_id = ?', [bankId]);
  if (!banks.length) throw routeError(404, 'Bank sampah tidak ditemukan.');
  const passwordHash = await bcrypt.hash(password, 12);
  try {
    const [result] = await pool.query(`
      INSERT INTO accounts (full_name, email, password_hash, phone_number, role, bank_id)
      VALUES (?, ?, ?, ?, 'operator', ?)
    `, [fullName, email, passwordHash, request.body.phoneNumber?.trim() || null, bankId]);
    response.status(201).json({ id: Number(result.insertId), fullName, email, role: 'operator', bankId });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') throw routeError(409, 'Email sudah terdaftar.');
    throw error;
  }
}));

contentRouter.patch('/admin/accounts/:id/status', requireAuth, requireRole('admin'), asyncRoute(async (request, response) => {
  const id = Number(request.params.id);
  const status = request.body?.status;
  if (!Number.isInteger(id) || id <= 0 || !['active', 'suspended'].includes(status)) {
    throw routeError(400, 'Akun atau status tidak valid.');
  }
  if (id === request.account.account_id && status === 'suspended') throw routeError(409, 'Admin tidak dapat menonaktifkan akunnya sendiri.');
  const [result] = await pool.query('UPDATE accounts SET account_status = ? WHERE account_id = ?', [status, id]);
  if (!result.affectedRows) throw routeError(404, 'Akun tidak ditemukan.');
  response.json({ id, status });
}));

contentRouter.patch('/admin/accounts/:id/bank', requireAuth, requireRole('admin'), asyncRoute(async (request, response) => {
  const id = Number(request.params.id);
  const bankId = request.body?.bankId === null ? null : parseBankId(request.body?.bankId);
  if (!Number.isInteger(id) || id <= 0) throw routeError(400, 'Nomor akun tidak valid.');
  const [accounts] = await pool.query('SELECT role FROM accounts WHERE account_id = ?', [id]);
  if (!accounts.length) throw routeError(404, 'Akun tidak ditemukan.');
  if (accounts[0].role !== 'operator') throw routeError(409, 'Penugasan bank hanya berlaku untuk akun pengelola.');
  if (bankId !== null) {
    const [banks] = await pool.query('SELECT bank_id FROM waste_banks WHERE bank_id = ?', [bankId]);
    if (!banks.length) throw routeError(404, 'Bank sampah tidak ditemukan.');
  }
  await pool.query('UPDATE accounts SET bank_id = ? WHERE account_id = ?', [bankId, id]);
  response.json({ id, bankId });
}));

contentRouter.get('/admin/banks', requireAuth, requireRole('admin'), asyncRoute(async (_request, response) => {
  const [rows] = await pool.query(`
    SELECT bank_id AS id, bank_name AS name, bank_type AS type, address,
      district, kelurahan, contact_phone AS contactPhone,
      service_hours AS serviceHours, operational_status AS operationalStatus,
      ST_Longitude(location) AS longitude, ST_Latitude(location) AS latitude,
      'bank' AS locationKind
    FROM waste_banks ORDER BY bank_name
  `);
  const [sites] = await pool.query(`
    SELECT site_id AS id, site_name AS name, 'tps3r' AS type, address,
      district, kelurahan, NULL AS contactPhone, NULL AS serviceHours,
      CASE WHEN operational_status = 'Available' THEN 'aktif' ELSE operational_status END AS operationalStatus,
      ST_Longitude(location) AS longitude, ST_Latitude(location) AS latitude,
      'site' AS locationKind
    FROM collection_sites
    WHERE site_type = 'TPS3R'
    ORDER BY site_name
  `);
  response.json([...rows, ...sites].map((row) => ({ ...row, id: Number(row.id), latitude: Number(row.latitude), longitude: Number(row.longitude) })));
}));

contentRouter.post('/admin/banks', requireAuth, requireRole('admin'), asyncRoute(async (request, response) => {
  const name = cleanText(request.body?.name, 'Nama bank', 3, 150);
  const address = cleanText(request.body?.address, 'Alamat', 5, 255);
  const bankType = request.body?.type;
  const latitude = Number(request.body?.latitude);
  const longitude = Number(request.body?.longitude);
  if (!['induk', 'unit', 'komunitas', 'lainnya', 'tps3r'].includes(bankType)) throw routeError(400, 'Jenis bank sampah tidak valid.');
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw routeError(400, 'Koordinat latitude dan longitude tidak valid.');
  }
  const status = request.body?.status || 'perlu_verifikasi';
  if (!['aktif', 'tidak_aktif', 'perlu_verifikasi'].includes(status)) throw routeError(400, 'Status operasional tidak valid.');
  if (bankType === 'tps3r') {
    const [result] = await pool.query(`
      INSERT INTO collection_sites (site_name, site_type, address, district, kelurahan, operational_status, location)
      VALUES (?, 'TPS3R', ?, ?, ?, ?, ST_GeomFromText(?, 4326, 'axis-order=long-lat'))
    `, [
      name, address, request.body.district?.trim() || null,
      request.body.kelurahan?.trim() || null, status,
      `POINT(${longitude} ${latitude})`
    ]);
    response.status(201).json({ id: Number(result.insertId), name, type: bankType, address, status, locationKind: 'site' });
    return;
  }
  const [result] = await pool.query(`
    INSERT INTO waste_banks
      (bank_name, bank_type, address, district, kelurahan, contact_phone, service_hours, operational_status, location)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ST_GeomFromText(?, 4326, 'axis-order=long-lat'))
  `, [
    name,
    bankType,
    address,
    request.body.district?.trim() || null,
    request.body.kelurahan?.trim() || null,
    request.body.contactPhone?.trim() || null,
    request.body.serviceHours?.trim() || null,
    status,
    `POINT(${longitude} ${latitude})`
  ]);
  response.status(201).json({ id: Number(result.insertId), name, type: bankType, address, status });
}));

contentRouter.patch('/admin/banks/:id', requireAuth, requireRole('admin'), asyncRoute(async (request, response) => {
  const id = Number(request.params.id);
  if (!Number.isInteger(id) || id <= 0) throw routeError(400, 'Nomor bank sampah tidak valid.');
  if (request.body?.locationKind === 'site') {
    const fields = [];
    const params = [];
    for (const [key, column, max, min] of [
      ['name', 'site_name', 150, 3],
      ['address', 'address', 255, 5],
      ['district', 'district', 80, 0],
      ['kelurahan', 'kelurahan', 80, 0]
    ]) {
      if (request.body[key] === undefined) continue;
      const value = request.body[key];
      if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) throw routeError(400, `${key} tidak valid.`);
      fields.push(`${column} = ?`);
      params.push(value.trim() || null);
    }
    if (request.body.status !== undefined) {
      if (!['aktif', 'tidak_aktif', 'perlu_verifikasi'].includes(request.body.status)) throw routeError(400, 'Status operasional tidak valid.');
      fields.push('operational_status = ?');
      params.push(request.body.status);
    }
    const hasLatitude = request.body.latitude !== undefined;
    const hasLongitude = request.body.longitude !== undefined;
    if (hasLatitude !== hasLongitude) throw routeError(400, 'Latitude dan longitude harus diubah bersama.');
    if (hasLatitude) {
      const latitude = Number(request.body.latitude);
      const longitude = Number(request.body.longitude);
      if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
        throw routeError(400, 'Koordinat latitude dan longitude tidak valid.');
      }
      fields.push("location = ST_GeomFromText(?, 4326, 'axis-order=long-lat')");
      params.push(`POINT(${longitude} ${latitude})`);
    }
    if (!fields.length) throw routeError(400, 'Tidak ada informasi lokasi untuk diperbarui.');
    params.push(id);
    const [result] = await pool.query(`UPDATE collection_sites SET ${fields.join(', ')} WHERE site_id = ? AND site_type = 'TPS3R'`, params);
    if (!result.affectedRows) throw routeError(404, 'Lokasi TPS3R tidak ditemukan.');
    response.json({ id, locationKind: 'site', updated: true });
    return;
  }
  const fields = [];
  const params = [];
  const stringFields = {
    name: ['bank_name', 150],
    address: ['address', 255],
    district: ['district', 80],
    kelurahan: ['kelurahan', 80],
    contactPhone: ['contact_phone', 25],
    serviceHours: ['service_hours', 120]
  };
  for (const [key, [column, max]] of Object.entries(stringFields)) {
    if (request.body[key] !== undefined) {
      if (typeof request.body[key] !== 'string' || request.body[key].length > max) throw routeError(400, `${key} tidak valid.`);
      fields.push(`${column} = ?`);
      params.push(request.body[key].trim() || null);
    }
  }
  if (request.body.type !== undefined) {
    if (!['induk', 'unit', 'komunitas', 'lainnya'].includes(request.body.type)) throw routeError(400, 'Jenis bank sampah tidak valid.');
    fields.push('bank_type = ?');
    params.push(request.body.type);
  }
  if (request.body.status !== undefined) {
    if (!['aktif', 'tidak_aktif', 'perlu_verifikasi'].includes(request.body.status)) throw routeError(400, 'Status operasional tidak valid.');
    fields.push('operational_status = ?');
    params.push(request.body.status);
  }
  const hasLatitude = request.body.latitude !== undefined;
  const hasLongitude = request.body.longitude !== undefined;
  if (hasLatitude !== hasLongitude) throw routeError(400, 'Latitude dan longitude harus diubah bersama.');
  if (hasLatitude) {
    const latitude = Number(request.body.latitude);
    const longitude = Number(request.body.longitude);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      throw routeError(400, 'Koordinat latitude dan longitude tidak valid.');
    }
    fields.push("location = ST_GeomFromText(?, 4326, 'axis-order=long-lat')");
    params.push(`POINT(${longitude} ${latitude})`);
  }
  if (!fields.length) throw routeError(400, 'Tidak ada informasi bank sampah untuk diperbarui.');
  params.push(id);
  const [result] = await pool.query(`UPDATE waste_banks SET ${fields.join(', ')} WHERE bank_id = ?`, params);
  if (!result.affectedRows) throw routeError(404, 'Bank sampah tidak ditemukan.');
  response.json({ id, updated: true });
}));

contentRouter.get('/reports/summary', requireAuth, requireRole('admin', 'operator'), asyncRoute(async (request, response) => {
  response.json(await buildReport({
    account: request.account,
    from: request.query.from,
    to: request.query.to,
    bankId: request.query.bankId
  }));
}));

contentRouter.get('/reports/export', requireAuth, requireRole('admin', 'operator'), asyncRoute(async (request, response, next) => {
  const report = await buildReport({
    account: request.account,
    from: request.query.from,
    to: request.query.to,
    bankId: request.query.bankId
  });
  const format = request.query.format;
  if (format === 'xlsx') {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'SIBAS';
    const summarySheet = workbook.addWorksheet('Ringkasan');
    summarySheet.columns = [
      { header: 'Metrik', key: 'metric', width: 30 },
      { header: 'Nilai', key: 'value', width: 22 }
    ];
    summarySheet.addRows([
      { metric: 'Total transaksi', value: report.summary.totalTransactions },
      { metric: 'Transaksi dikonfirmasi', value: report.summary.confirmedTransactions },
      { metric: 'Transaksi menunggu', value: report.summary.pendingTransactions },
      { metric: 'Sampah terkumpul (kg)', value: report.summary.totalWeightKg },
      { metric: 'Nilai setoran (Rp)', value: report.summary.totalValue }
    ]);
    const categorySheet = workbook.addWorksheet('Per Jenis');
    categorySheet.columns = [
      { header: 'Jenis sampah', key: 'category', width: 26 },
      { header: 'Transaksi', key: 'transactions', width: 15 },
      { header: 'Berat (kg)', key: 'weightKg', width: 16 },
      { header: 'Nilai (Rp)', key: 'totalValue', width: 20 }
    ];
    categorySheet.addRows(report.byCategory);
    const monthlySheet = workbook.addWorksheet('Per Bulan');
    monthlySheet.columns = [
      { header: 'Bulan', key: 'month', width: 18 },
      { header: 'Transaksi', key: 'transactions', width: 15 },
      { header: 'Berat (kg)', key: 'weightKg', width: 16 },
      { header: 'Nilai (Rp)', key: 'totalValue', width: 20 }
    ];
    monthlySheet.addRows(report.byMonth);
    const bankSheet = workbook.addWorksheet('Per Lokasi');
    bankSheet.columns = [
      { header: 'Bank sampah', key: 'bankName', width: 36 },
      { header: 'Transaksi', key: 'transactions', width: 15 },
      { header: 'Berat (kg)', key: 'weightKg', width: 16 },
      { header: 'Nilai (Rp)', key: 'totalValue', width: 20 }
    ];
    bankSheet.addRows(report.byBank);
    const transactionSheet = workbook.addWorksheet('Transaksi');
    transactionSheet.columns = [
      { header: 'ID', key: 'id', width: 12 },
      { header: 'Tanggal', key: 'date', width: 22 },
      { header: 'Nasabah', key: 'customer', width: 26 },
      { header: 'Lokasi', key: 'bank', width: 36 },
      { header: 'Jenis sampah', key: 'category', width: 20 },
      { header: 'Berat (kg)', key: 'weightKg', width: 15 },
      { header: 'Harga/kg', key: 'pricePerKg', width: 15 },
      { header: 'Nilai', key: 'totalValue', width: 18 },
      { header: 'Status', key: 'status', width: 16 }
    ];
    transactionSheet.addRows(report.transactions);
    for (const sheet of workbook.worksheets) {
      sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
      sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF327B46' } };
      sheet.views = [{ state: 'frozen', ySplit: 1 }];
      sheet.autoFilter = { from: 'A1', to: `${String.fromCharCode(64 + sheet.columnCount)}1` };
    }
    response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    response.setHeader('Content-Disposition', 'attachment; filename="laporan-sibas.xlsx"');
    await workbook.xlsx.write(response);
    response.end();
    return;
  }
  if (format === 'pdf') {
    response.setHeader('Content-Type', 'application/pdf');
    response.setHeader('Content-Disposition', 'attachment; filename="laporan-sibas.pdf"');
    const document = new PDFDocument({ size: 'A4', margin: 44, bufferPages: true });
    document.on('error', next);
    document.pipe(response);
    document.fontSize(20).fillColor('#245f37').text('Laporan SIBAS', { continued: false });
    document.moveDown(0.3).fontSize(9).fillColor('#657168')
      .text(`Periode: ${request.query.from || 'Semua'} sampai ${request.query.to || 'Hari ini'}`)
      .text(`Dibuat: ${new Date().toLocaleString('id-ID')}`);
    document.moveDown().fontSize(12).fillColor('#26382c').text('Ringkasan');
    document.fontSize(10).fillColor('#4d5b51')
      .text(`Total transaksi: ${report.summary.totalTransactions}`)
      .text(`Terkonfirmasi: ${report.summary.confirmedTransactions}  |  Menunggu: ${report.summary.pendingTransactions}  |  Ditolak: ${report.summary.rejectedTransactions}`)
      .text(`Berat terkonfirmasi: ${Number(report.summary.totalWeightKg).toLocaleString('id-ID')} kg`)
      .text(`Nilai setoran: Rp${Number(report.summary.totalValue).toLocaleString('id-ID')}`);
    document.moveDown().fontSize(12).fillColor('#26382c').text('Rekap per jenis sampah');
    for (const row of report.byCategory) {
      document.fontSize(9).fillColor('#4d5b51')
        .text(`${row.category || row.categoryCode}: ${Number(row.weightKg).toLocaleString('id-ID')} kg · ${row.transactions} transaksi · Rp${Number(row.totalValue).toLocaleString('id-ID')}`);
    }
    document.moveDown().fontSize(12).fillColor('#26382c').text('Rekap per lokasi');
    for (const row of report.byBank) {
      document.fontSize(9).fillColor('#4d5b51')
        .text(`${row.bankName}: ${Number(row.weightKg).toLocaleString('id-ID')} kg · ${row.transactions} transaksi`);
    }
    document.end();
    return;
  }
  throw routeError(400, 'Format ekspor harus pdf atau xlsx.');
}));
