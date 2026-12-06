import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { pool } from '../db.js';
import { requireAssignedBank, requireAuth, requireRole } from '../middleware/auth.js';
import {
  adjustWallet,
  createDeposit,
  getWallet,
  getWalletLedger,
  listCustomerTransactions,
  listDeposits,
  listWithdrawals,
  processWithdrawal,
  requestWithdrawal,
  updateDepositStatus
} from '../services/transactions.js';

export const operationsRouter = Router();

const asyncRoute = (handler) => (request, response, next) => {
  Promise.resolve(handler(request, response, next)).catch(next);
};

function routeError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function positiveId(value, label) {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw routeError(400, `${label} tidak valid.`);
  return id;
}

function sqlDateTime(value, label) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) throw routeError(400, `${label} tidak valid.`);
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

function scopedBankId(account, requestedBankId) {
  if (account.role === 'admin') {
    return positiveId(requestedBankId, 'Bank sampah');
  }
  if (!account.bank_id) throw routeError(403, 'Akun pengelola belum ditugaskan ke bank sampah.');
  if (requestedBankId !== undefined && Number(requestedBankId) !== account.bank_id) {
    throw routeError(403, 'Bank sampah ini bukan bagian dari penugasan akun Anda.');
  }
  return account.bank_id;
}

async function notifyOperators(connection, bankId, type, title, message, relatedId) {
  const [accounts] = await connection.query(`
    SELECT account_id FROM accounts
    WHERE bank_id = ? AND role = 'operator' AND account_status = 'active'
  `, [bankId]);
  for (const account of accounts) {
    await connection.query(`
      INSERT INTO notifications (account_id, notification_type, title, message, related_id)
      VALUES (?, ?, ?, ?, ?)
    `, [account.account_id, type, title, message, relatedId]);
  }
}

async function notifyAccount(connection, accountId, type, title, message, relatedId) {
  await connection.query(`
    INSERT INTO notifications (account_id, notification_type, title, message, related_id)
    VALUES (?, ?, ?, ?, ?)
  `, [accountId, type, title, message, relatedId]);
}

operationsRouter.get('/categories', asyncRoute(async (request, response) => {
  const bankId = request.query.bankId ? positiveId(request.query.bankId, 'Bank sampah') : null;
  const params = bankId ? [bankId] : [];
  const [rows] = await pool.query(`
    SELECT category.category_code AS code, category.display_name AS name,
      category.description, category.unit, category.acceptance_rules AS defaultRules,
      category.is_active AS isActive, service.price_per_kg AS pricePerKg,
      service.acceptance_rules AS bankRules, service.is_active AS serviceActive
    FROM waste_categories category
    LEFT JOIN bank_services service
      ON service.category_code = category.category_code ${bankId ? 'AND service.bank_id = ?' : ''}
    WHERE category.is_active = 1
    ORDER BY category.display_name
  `, params);
  response.json(rows.map((row) => ({
    ...row,
    isActive: Boolean(row.isActive),
    serviceActive: row.serviceActive === null ? null : Boolean(row.serviceActive),
    pricePerKg: row.pricePerKg === null ? null : Number(row.pricePerKg)
  })));
}));

operationsRouter.get('/schedules', asyncRoute(async (request, response) => {
  const clauses = ['schedule.status = \'scheduled\'', 'schedule.start_at >= NOW()'];
  const params = [];
  if (request.query.bankId) {
    clauses.push('schedule.bank_id = ?');
    params.push(positiveId(request.query.bankId, 'Bank sampah'));
  }
  if (request.query.type && ['deposit', 'pickup'].includes(request.query.type)) {
    clauses.push('schedule.schedule_type = ?');
    params.push(request.query.type);
  }
  const [rows] = await pool.query(`
    SELECT schedule.schedule_id AS id, schedule.bank_id AS bankId,
      bank.bank_name AS bankName, bank.address AS bankAddress,
      bank.contact_phone AS contactPhone, schedule.schedule_type AS type,
      schedule.title, schedule.location, schedule.start_at AS startAt,
      schedule.end_at AS endAt, schedule.notes
    FROM collection_schedules schedule
    JOIN waste_banks bank ON bank.bank_id = schedule.bank_id
    WHERE ${clauses.join(' AND ')}
    ORDER BY schedule.start_at
    LIMIT 100
  `, params);
  response.json(rows.map((row) => ({ ...row, id: Number(row.id), bankId: Number(row.bankId) })));
}));

operationsRouter.post('/schedules/:scheduleId/reminder', requireAuth, requireRole('customer'), asyncRoute(async (request, response) => {
  const scheduleId = positiveId(request.params.scheduleId, 'Jadwal');
  const [rows] = await pool.query(`
    SELECT schedule_id FROM collection_schedules
    WHERE schedule_id = ? AND status = 'scheduled' AND start_at > NOW()
    LIMIT 1
  `, [scheduleId]);
  if (!rows.length) throw routeError(404, 'Jadwal aktif mendatang tidak ditemukan.');
  await pool.query(`
    INSERT INTO schedule_reminders (account_id, schedule_id)
    VALUES (?, ?)
    ON DUPLICATE KEY UPDATE schedule_id = VALUES(schedule_id)
  `, [request.account.account_id, scheduleId]);
  response.status(201).json({ scheduleId, reminderEnabled: true });
}));

operationsRouter.delete('/schedules/:scheduleId/reminder', requireAuth, requireRole('customer'), asyncRoute(async (request, response) => {
  const scheduleId = positiveId(request.params.scheduleId, 'Jadwal');
  await pool.query('DELETE FROM schedule_reminders WHERE account_id = ? AND schedule_id = ?', [request.account.account_id, scheduleId]);
  response.status(204).end();
}));

operationsRouter.get('/notifications', requireAuth, asyncRoute(async (request, response) => {
  const [notifications] = await pool.query(`
    SELECT notification_id AS id, notification_type AS type, title, message,
      related_id AS relatedId, read_at AS readAt, created_at AS createdAt
    FROM notifications
    WHERE account_id = ?
    ORDER BY created_at DESC
    LIMIT 100
  `, [request.account.account_id]);
  const [reminders] = await pool.query(`
    SELECT CONCAT('schedule-', schedule.schedule_id) AS id,
      'schedule_reminder' AS type,
      schedule.title,
      CONCAT('Jadwal ', IF(schedule.schedule_type = 'pickup', 'penjemputan', 'penyetoran'),
        ' di ', schedule.location) AS message,
      schedule.schedule_id AS relatedId,
      NULL AS readAt,
      schedule.start_at AS createdAt
    FROM schedule_reminders reminder
    JOIN collection_schedules schedule ON schedule.schedule_id = reminder.schedule_id
    WHERE reminder.account_id = ? AND schedule.status = 'scheduled' AND schedule.start_at > NOW()
    ORDER BY schedule.start_at
    LIMIT 50
  `, [request.account.account_id]);
  response.json([...notifications, ...reminders].map((row) => ({
    ...row,
    id: String(row.id).startsWith('schedule-') ? String(row.id) : Number(row.id),
    relatedId: row.relatedId === null ? null : Number(row.relatedId)
  })));
}));

operationsRouter.get('/customer/schedule-reminders', requireAuth, requireRole('customer'), asyncRoute(async (request, response) => {
  const [rows] = await pool.query(`
    SELECT schedule_id AS scheduleId
    FROM schedule_reminders
    WHERE account_id = ?
  `, [request.account.account_id]);
  response.json(rows.map((row) => Number(row.scheduleId)));
}));

operationsRouter.patch('/notifications/:notificationId/read', requireAuth, asyncRoute(async (request, response) => {
  const id = positiveId(request.params.notificationId, 'Notifikasi');
  const [result] = await pool.query(`
    UPDATE notifications SET read_at = NOW()
    WHERE notification_id = ? AND account_id = ?
  `, [id, request.account.account_id]);
  if (!result.affectedRows) throw routeError(404, 'Notifikasi tidak ditemukan.');
  response.json({ id, read: true });
}));

operationsRouter.get('/customer/wallet', requireAuth, requireRole('customer'), asyncRoute(async (request, response) => {
  response.json(await getWallet(request.account.customer_id));
}));

operationsRouter.get('/customer/wallet/ledger', requireAuth, requireRole('customer'), asyncRoute(async (request, response) => {
  response.json(await getWalletLedger(request.account.customer_id));
}));

operationsRouter.get('/customer/transactions', requireAuth, requireRole('customer'), asyncRoute(async (request, response) => {
  response.json(await listCustomerTransactions(request.account.customer_id));
}));

operationsRouter.get('/customer/withdrawals', requireAuth, requireRole('customer'), asyncRoute(async (request, response) => {
  response.json(await listWithdrawals({ account: request.account, status: request.query.status }));
}));

operationsRouter.post('/customer/withdrawals', requireAuth, requireRole('customer'), asyncRoute(async (request, response) => {
  const result = await requestWithdrawal({
    account: request.account,
    bankId: request.body?.bankId,
    amount: request.body?.amount
  });
  response.status(201).json(result);
}));

operationsRouter.get('/customer/pickups', requireAuth, requireRole('customer'), asyncRoute(async (request, response) => {
  const [rows] = await pool.query(`
    SELECT pickup.pickup_id AS id, pickup.bank_id AS bankId, bank.bank_name AS bankName,
      pickup.pickup_address AS address, pickup.requested_for AS requestedFor,
      pickup.status, pickup.notes, schedule.title AS scheduleTitle
    FROM pickup_requests pickup
    JOIN waste_banks bank ON bank.bank_id = pickup.bank_id
    LEFT JOIN collection_schedules schedule ON schedule.schedule_id = pickup.schedule_id
    WHERE pickup.customer_id = ?
    ORDER BY pickup.created_at DESC
    LIMIT 100
  `, [request.account.customer_id]);
  response.json(rows.map((row) => ({ ...row, id: Number(row.id), bankId: Number(row.bankId) })));
}));

operationsRouter.post('/customer/pickups', requireAuth, requireRole('customer'), asyncRoute(async (request, response) => {
  const bankId = positiveId(request.body?.bankId, 'Bank sampah');
  const address = request.body?.address?.trim();
  const requestedFor = sqlDateTime(request.body?.requestedFor, 'Tanggal penjemputan');
  if (typeof address !== 'string' || address.length < 8 || address.length > 255) {
    throw routeError(400, 'Alamat penjemputan wajib diisi (8–255 karakter).');
  }
  if (new Date(requestedFor.replace(' ', 'T') + 'Z') <= new Date()) {
    throw routeError(400, 'Tanggal penjemputan harus di masa mendatang.');
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [banks] = await connection.query(`
      SELECT bank_id FROM waste_banks WHERE bank_id = ? AND operational_status = 'aktif'
    `, [bankId]);
    if (!banks.length) throw routeError(409, 'Bank sampah tidak ditemukan atau tidak aktif.');
    let scheduleId = null;
    if (request.body?.scheduleId) {
      scheduleId = positiveId(request.body.scheduleId, 'Jadwal');
      const [schedules] = await connection.query(`
        SELECT schedule_id FROM collection_schedules
        WHERE schedule_id = ? AND bank_id = ? AND schedule_type = 'pickup'
          AND status = 'scheduled'
      `, [scheduleId, bankId]);
      if (!schedules.length) throw routeError(400, 'Jadwal penjemputan tidak sesuai dengan bank yang dipilih.');
    }
    const [result] = await connection.query(`
      INSERT INTO pickup_requests (customer_id, bank_id, schedule_id, pickup_address, requested_for, notes)
      VALUES (?, ?, ?, ?, ?, ?)
    `, [
      request.account.customer_id,
      bankId,
      scheduleId,
      address,
      requestedFor,
      typeof request.body.notes === 'string' ? request.body.notes.trim().slice(0, 500) || null : null
    ]);
    await notifyOperators(connection, bankId, 'pickup', 'Permintaan penjemputan baru', `Permintaan baru untuk ${address}.`, result.insertId);
    await connection.commit();
    response.status(201).json({ id: Number(result.insertId), status: 'requested' });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

operationsRouter.patch('/customer/pickups/:pickupId/cancel', requireAuth, requireRole('customer'), asyncRoute(async (request, response) => {
  const id = positiveId(request.params.pickupId, 'Permintaan penjemputan');
  const [result] = await pool.query(`
    UPDATE pickup_requests SET status = 'cancelled'
    WHERE pickup_id = ? AND customer_id = ? AND status = 'requested'
  `, [id, request.account.customer_id]);
  if (!result.affectedRows) throw routeError(409, 'Permintaan tidak ditemukan atau sudah diproses.');
  response.json({ id, status: 'cancelled' });
}));

operationsRouter.get('/operator/customers', requireAuth, requireRole('operator', 'admin'), asyncRoute(async (request, response) => {
  const bankId = request.account.role === 'admin' && request.query.bankId
    ? positiveId(request.query.bankId, 'Bank sampah')
    : request.account.bank_id;
  if (request.account.role === 'operator' && !bankId) throw routeError(403, 'Akun belum ditugaskan ke bank sampah.');
  const search = typeof request.query.search === 'string' ? request.query.search.trim() : '';
  const params = [];
  const clauses = [];
  if (bankId) {
    clauses.push('(customer.home_bank_id = ? OR EXISTS (SELECT 1 FROM deposit_transactions d WHERE d.customer_id = customer.customer_id AND d.bank_id = ?))');
    params.push(bankId, bankId);
  }
  if (search) {
    clauses.push('(customer.full_name LIKE ? OR customer.customer_number LIKE ? OR customer.phone_number LIKE ?)');
    const term = `%${search}%`;
    params.push(term, term, term);
  }
  const [rows] = await pool.query(`
    SELECT customer.customer_id AS id, customer.customer_number AS customerNumber,
      customer.full_name AS fullName, customer.phone_number AS phoneNumber,
      customer.district, customer.kelurahan, customer.joined_at AS joinedAt,
      COALESCE(SUM(wallet.balance), 0) AS balance
    FROM customers customer
    LEFT JOIN customer_wallets wallet ON wallet.customer_id = customer.customer_id
    ${clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''}
    GROUP BY customer.customer_id
    ORDER BY customer.full_name
    LIMIT 300
  `, params);
  response.json(rows.map((row) => ({
    ...row,
    id: Number(row.id),
    balance: Number(row.balance)
  })));
}));

operationsRouter.post('/operator/customers', requireAuth, requireRole('operator', 'admin'), asyncRoute(async (request, response) => {
  const bankId = scopedBankId(request.account, request.body?.bankId);
  const fullName = request.body?.fullName?.trim();
  if (typeof fullName !== 'string' || fullName.length < 2 || fullName.length > 100) {
    throw routeError(400, 'Nama nasabah wajib diisi (2–100 karakter).');
  }
  const customerNumber = `SBS-${randomBytes(5).toString('hex').toUpperCase()}`;
  const [result] = await pool.query(`
    INSERT INTO customers (customer_number, full_name, phone_number, district, kelurahan, home_bank_id, created_by_account_id)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `, [
    customerNumber,
    fullName,
    request.body.phoneNumber?.trim() || null,
    request.body.district?.trim() || null,
    request.body.kelurahan?.trim() || null,
    bankId,
    request.account.account_id
  ]);
  response.status(201).json({
    id: Number(result.insertId),
    customerNumber,
    fullName,
    bankId
  });
}));

operationsRouter.patch('/operator/customers/:customerId', requireAuth, requireRole('operator', 'admin'), asyncRoute(async (request, response) => {
  const customerId = positiveId(request.params.customerId, 'Nasabah');
  const bankId = request.account.role === 'operator' ? request.account.bank_id : Number(request.body?.bankId || 0);
  if (!bankId) throw routeError(400, 'Bank sampah wajib dipilih.');
  requireAssignedBank(request, bankId);
  const fields = [];
  const params = [];
  for (const [key, column, max] of [
    ['fullName', 'full_name', 100],
    ['phoneNumber', 'phone_number', 25],
    ['district', 'district', 80],
    ['kelurahan', 'kelurahan', 80]
  ]) {
    if (request.body?.[key] !== undefined) {
      const value = request.body[key];
      if (value !== null && (typeof value !== 'string' || value.length > max)) throw routeError(400, `${key} tidak valid.`);
      fields.push(`${column} = ?`);
      params.push(typeof value === 'string' ? value.trim() || null : null);
    }
  }
  if (!fields.length) throw routeError(400, 'Tidak ada informasi nasabah untuk diperbarui.');
  params.push(customerId);
  const [result] = await pool.query(`
    UPDATE customers SET ${fields.join(', ')}
    WHERE customer_id = ? AND (home_bank_id = ? OR EXISTS (
      SELECT 1 FROM deposit_transactions d WHERE d.customer_id = customers.customer_id AND d.bank_id = ?
    ))
  `, [...params, bankId, bankId]);
  if (!result.affectedRows) throw routeError(404, 'Nasabah tidak ditemukan untuk bank ini.');
  response.json({ id: customerId, updated: true });
}));

operationsRouter.get('/operator/services', requireAuth, requireRole('operator', 'admin'), asyncRoute(async (request, response) => {
  const bankId = scopedBankId(request.account, request.query.bankId ?? request.account.bank_id);
  const [rows] = await pool.query(`
    SELECT category.category_code AS code, category.display_name AS name,
      category.unit AS defaultUnit, category.is_active AS categoryActive,
      service.price_per_kg AS pricePerKg, service.unit,
      COALESCE(service.acceptance_rules, category.acceptance_rules) AS acceptanceRules,
      service.is_active AS serviceActive
    FROM waste_categories category
    LEFT JOIN bank_services service
      ON service.category_code = category.category_code AND service.bank_id = ?
    ORDER BY category.display_name
  `, [bankId]);
  response.json(rows.map((row) => ({
    ...row,
    categoryActive: Boolean(row.categoryActive),
    serviceActive: row.serviceActive === null ? false : Boolean(row.serviceActive),
    pricePerKg: row.pricePerKg === null ? null : Number(row.pricePerKg)
  })));
}));

operationsRouter.get('/operator/bank-profile', requireAuth, requireRole('operator'), asyncRoute(async (request, response) => {
  const bankId = scopedBankId(request.account);
  const [rows] = await pool.query(`
    SELECT bank_id AS id, bank_name AS name, address, district, kelurahan,
      contact_phone AS contactPhone, service_hours AS serviceHours,
      ST_Longitude(location) AS longitude, ST_Latitude(location) AS latitude
    FROM waste_banks
    WHERE bank_id = ?
    LIMIT 1
  `, [bankId]);
  if (!rows.length) throw routeError(404, 'Bank sampah yang ditugaskan tidak ditemukan.');
  response.json({
    ...rows[0],
    id: Number(rows[0].id),
    latitude: Number(rows[0].latitude),
    longitude: Number(rows[0].longitude)
  });
}));

operationsRouter.put('/operator/bank-profile', requireAuth, requireRole('operator'), asyncRoute(async (request, response) => {
  const bankId = scopedBankId(request.account);
  const fields = [];
  const params = [];
  const stringFields = {
    name: ['bank_name', 150, 3],
    address: ['address', 255, 5],
    district: ['district', 80, 0],
    kelurahan: ['kelurahan', 80, 0],
    contactPhone: ['contact_phone', 25, 0],
    serviceHours: ['service_hours', 120, 0]
  };
  for (const [key, [column, max, min]] of Object.entries(stringFields)) {
    if (request.body?.[key] === undefined) continue;
    const value = request.body[key];
    if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) {
      throw routeError(400, `${key} tidak valid.`);
    }
    fields.push(`${column} = ?`);
    params.push(value.trim() || null);
  }
  const hasLatitude = request.body?.latitude !== undefined;
  const hasLongitude = request.body?.longitude !== undefined;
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
  if (!fields.length) throw routeError(400, 'Tidak ada informasi profil bank untuk diperbarui.');
  params.push(bankId);
  const [result] = await pool.query(`UPDATE waste_banks SET ${fields.join(', ')} WHERE bank_id = ?`, params);
  if (!result.affectedRows) throw routeError(404, 'Bank sampah yang ditugaskan tidak ditemukan.');
  response.json({ bankId, updated: true });
}));

operationsRouter.put('/operator/services/:categoryCode', requireAuth, requireRole('operator', 'admin'), asyncRoute(async (request, response) => {
  const bankId = scopedBankId(request.account, request.body?.bankId ?? request.account.bank_id);
  const categoryCode = request.params.categoryCode;
  const price = Number(request.body?.pricePerKg);
  if (!Number.isFinite(price) || price < 0 || price > 100000000) throw routeError(400, 'Harga per kilogram tidak valid.');
  const rules = typeof request.body?.acceptanceRules === 'string' ? request.body.acceptanceRules.trim().slice(0, 2000) : '';
  const isActive = request.body?.isActive !== false;
  const [categories] = await pool.query('SELECT category_code FROM waste_categories WHERE category_code = ? AND is_active = 1', [categoryCode]);
  if (!categories.length) throw routeError(404, 'Kategori aktif tidak ditemukan.');
  await pool.query(`
    INSERT INTO bank_services (bank_id, category_code, price_per_kg, acceptance_rules, is_active)
    VALUES (?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE price_per_kg = VALUES(price_per_kg),
      acceptance_rules = VALUES(acceptance_rules), is_active = VALUES(is_active)
  `, [bankId, categoryCode, price, rules || null, isActive ? 1 : 0]);
  response.json({ bankId, categoryCode, pricePerKg: price, isActive });
}));

operationsRouter.get('/operator/deposits', requireAuth, requireRole('operator', 'admin'), asyncRoute(async (request, response) => {
  response.json(await listDeposits({
    account: request.account,
    status: request.query.status,
    search: typeof request.query.search === 'string' ? request.query.search.trim() : '',
    from: request.query.from,
    to: request.query.to
  }));
}));

operationsRouter.post('/operator/deposits', requireAuth, requireRole('operator', 'admin'), asyncRoute(async (request, response) => {
  const bankId = scopedBankId(request.account, request.body?.bankId ?? request.account.bank_id);
  const deposit = await createDeposit({
    account: { ...request.account, bank_id: bankId },
    customerId: request.body?.customerId,
    categoryCode: request.body?.categoryCode,
    weightKg: request.body?.weightKg
  });
  response.status(201).json(deposit);
}));

operationsRouter.patch('/operator/deposits/:transactionId/status', requireAuth, requireRole('operator', 'admin'), asyncRoute(async (request, response) => {
  response.json(await updateDepositStatus({
    account: request.account,
    transactionId: request.params.transactionId,
    status: request.body?.status,
    notes: request.body?.notes
  }));
}));

operationsRouter.post('/operator/wallet-adjustments', requireAuth, requireRole('operator', 'admin'), asyncRoute(async (request, response) => {
  const bankId = scopedBankId(request.account, request.body?.bankId ?? request.account.bank_id);
  response.status(201).json(await adjustWallet({
    account: request.account,
    customerId: request.body?.customerId,
    bankId,
    direction: request.body?.direction,
    amount: request.body?.amount,
    memo: request.body?.memo
  }));
}));

operationsRouter.get('/operator/withdrawals', requireAuth, requireRole('operator', 'admin'), asyncRoute(async (request, response) => {
  response.json(await listWithdrawals({ account: request.account, status: request.query.status }));
}));

operationsRouter.patch('/operator/withdrawals/:withdrawalId/status', requireAuth, requireRole('operator', 'admin'), asyncRoute(async (request, response) => {
  response.json(await processWithdrawal({
    account: request.account,
    withdrawalId: request.params.withdrawalId,
    status: request.body?.status,
    notes: request.body?.notes
  }));
}));

operationsRouter.get('/operator/pickups', requireAuth, requireRole('operator', 'admin'), asyncRoute(async (request, response) => {
  const clauses = [];
  const params = [];
  if (request.account.role === 'operator') {
    clauses.push('pickup.bank_id = ?');
    params.push(request.account.bank_id);
  }
  if (request.query.status) {
    clauses.push('pickup.status = ?');
    params.push(request.query.status);
  }
  const [rows] = await pool.query(`
    SELECT pickup.pickup_id AS id, pickup.customer_id AS customerId,
      customer.full_name AS customerName, customer.phone_number AS phoneNumber,
      pickup.bank_id AS bankId, bank.bank_name AS bankName,
      pickup.pickup_address AS address, pickup.requested_for AS requestedFor,
      pickup.status, pickup.notes
    FROM pickup_requests pickup
    JOIN customers customer ON customer.customer_id = pickup.customer_id
    JOIN waste_banks bank ON bank.bank_id = pickup.bank_id
    ${clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''}
    ORDER BY pickup.requested_for
    LIMIT 300
  `, params);
  response.json(rows.map((row) => ({ ...row, id: Number(row.id), customerId: Number(row.customerId), bankId: Number(row.bankId) })));
}));

operationsRouter.patch('/operator/pickups/:pickupId/status', requireAuth, requireRole('operator', 'admin'), asyncRoute(async (request, response) => {
  const id = positiveId(request.params.pickupId, 'Permintaan penjemputan');
  const status = request.body?.status;
  const allowed = ['scheduled', 'in_progress', 'completed', 'rejected'];
  if (!allowed.includes(status)) throw routeError(400, 'Status penjemputan tidak valid.');
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.query(`
      SELECT pickup_id, customer_id, bank_id, status FROM pickup_requests WHERE pickup_id = ? FOR UPDATE
    `, [id]);
    const pickup = rows[0];
    if (!pickup) throw routeError(404, 'Permintaan penjemputan tidak ditemukan.');
    if (request.account.role === 'operator' && Number(pickup.bank_id) !== request.account.bank_id) {
      throw routeError(403, 'Permintaan ini bukan milik bank yang ditugaskan.');
    }
    const transitions = {
      requested: ['scheduled', 'rejected'],
      scheduled: ['in_progress', 'rejected'],
      in_progress: ['completed']
    };
    if (!transitions[pickup.status]?.includes(status)) throw routeError(409, 'Perubahan status penjemputan tidak diizinkan.');
    await connection.query(`
      UPDATE pickup_requests
      SET status = ?, assigned_to_account_id = ?, notes = COALESCE(?, notes)
      WHERE pickup_id = ?
    `, [status, request.account.account_id, request.body?.notes?.trim() || null, id]);
    await connection.query(`
      SELECT account_id FROM accounts WHERE customer_id = ? AND role = 'customer' AND account_status = 'active'
    `, [pickup.customer_id]).then(async ([accounts]) => {
      for (const customerAccount of accounts) {
        await notifyAccount(connection, customerAccount.account_id, 'pickup', 'Status penjemputan diperbarui', `Permintaan penjemputan Anda sekarang berstatus ${status}.`, id);
      }
    });
    await connection.commit();
    response.json({ id, status });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

operationsRouter.get('/operator/schedules', requireAuth, requireRole('operator', 'admin'), asyncRoute(async (request, response) => {
  const clauses = [];
  const params = [];
  if (request.account.role === 'operator') {
    clauses.push('schedule.bank_id = ?');
    params.push(request.account.bank_id);
  } else if (request.query.bankId) {
    clauses.push('schedule.bank_id = ?');
    params.push(positiveId(request.query.bankId, 'Bank sampah'));
  }
  if (request.query.status) {
    clauses.push('schedule.status = ?');
    params.push(request.query.status);
  }
  const [rows] = await pool.query(`
    SELECT schedule.schedule_id AS id, schedule.bank_id AS bankId,
      bank.bank_name AS bankName, schedule.schedule_type AS type, schedule.title,
      schedule.location, schedule.start_at AS startAt, schedule.end_at AS endAt,
      schedule.notes, schedule.status
    FROM collection_schedules schedule
    JOIN waste_banks bank ON bank.bank_id = schedule.bank_id
    ${clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''}
    ORDER BY schedule.start_at DESC
    LIMIT 300
  `, params);
  response.json(rows.map((row) => ({ ...row, id: Number(row.id), bankId: Number(row.bankId) })));
}));

operationsRouter.post('/operator/schedules', requireAuth, requireRole('operator', 'admin'), asyncRoute(async (request, response) => {
  const bankId = scopedBankId(request.account, request.body?.bankId ?? request.account.bank_id);
  const { type, title, location } = request.body || {};
  if (!['deposit', 'pickup'].includes(type)) throw routeError(400, 'Jenis jadwal tidak valid.');
  if (typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 120) throw routeError(400, 'Judul jadwal wajib diisi (3–120 karakter).');
  if (typeof location !== 'string' || location.trim().length < 3 || location.trim().length > 255) throw routeError(400, 'Lokasi jadwal wajib diisi.');
  const startAt = sqlDateTime(request.body.startAt, 'Waktu mulai');
  const endAt = request.body.endAt ? sqlDateTime(request.body.endAt, 'Waktu selesai') : null;
  if (endAt && endAt <= startAt) throw routeError(400, 'Waktu selesai harus setelah waktu mulai.');
  const [result] = await pool.query(`
    INSERT INTO collection_schedules
      (bank_id, schedule_type, title, location, start_at, end_at, notes, created_by_account_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `, [
    bankId, type, title.trim(), location.trim(), startAt, endAt,
    typeof request.body.notes === 'string' ? request.body.notes.trim().slice(0, 500) || null : null,
    request.account.account_id
  ]);
  response.status(201).json({ id: Number(result.insertId), bankId, type, title: title.trim(), location: location.trim(), startAt, status: 'scheduled' });
}));

operationsRouter.patch('/operator/schedules/:scheduleId', requireAuth, requireRole('operator', 'admin'), asyncRoute(async (request, response) => {
  const id = positiveId(request.params.scheduleId, 'Jadwal');
  const [rows] = await pool.query('SELECT schedule_id, bank_id, status FROM collection_schedules WHERE schedule_id = ?', [id]);
  const schedule = rows[0];
  if (!schedule) throw routeError(404, 'Jadwal tidak ditemukan.');
  requireAssignedBank(request, schedule.bank_id);
  const allowedStatuses = ['scheduled', 'cancelled', 'completed'];
  const status = request.body?.status || schedule.status;
  if (!allowedStatuses.includes(status)) throw routeError(400, 'Status jadwal tidak valid.');
  const fields = [];
  const params = [];
  if (request.body.title !== undefined) {
    if (typeof request.body.title !== 'string' || request.body.title.trim().length < 3 || request.body.title.length > 120) throw routeError(400, 'Judul jadwal tidak valid.');
    fields.push('title = ?');
    params.push(request.body.title.trim());
  }
  if (request.body.location !== undefined) {
    if (typeof request.body.location !== 'string' || request.body.location.trim().length < 3 || request.body.location.length > 255) throw routeError(400, 'Lokasi jadwal tidak valid.');
    fields.push('location = ?');
    params.push(request.body.location.trim());
  }
  if (request.body.startAt !== undefined) {
    fields.push('start_at = ?');
    params.push(sqlDateTime(request.body.startAt, 'Waktu mulai'));
  }
  if (request.body.endAt !== undefined) {
    fields.push('end_at = ?');
    params.push(request.body.endAt ? sqlDateTime(request.body.endAt, 'Waktu selesai') : null);
  }
  if (request.body.notes !== undefined) {
    fields.push('notes = ?');
    params.push(typeof request.body.notes === 'string' ? request.body.notes.trim().slice(0, 500) || null : null);
  }
  fields.push('status = ?');
  params.push(status, id);
  await pool.query(`UPDATE collection_schedules SET ${fields.join(', ')} WHERE schedule_id = ?`, params);
  response.json({ id, status });
}));
