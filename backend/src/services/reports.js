import { pool } from '../db.js';

function createError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function validateDate(value, label) {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) {
    throw createError(400, `${label} harus berformat YYYY-MM-DD.`);
  }
  return value;
}

export async function buildReport({ account, from: rawFrom, to: rawTo, bankId: rawBankId }) {
  const from = validateDate(rawFrom, 'Tanggal awal');
  const to = validateDate(rawTo, 'Tanggal akhir');
  if (from && to && from > to) throw createError(400, 'Tanggal awal harus sebelum atau sama dengan tanggal akhir.');
  const clauses = [];
  const params = [];
  if (from) {
    clauses.push('d.transaction_date >= ?');
    params.push(`${from} 00:00:00`);
  }
  if (to) {
    clauses.push('d.transaction_date < DATE_ADD(?, INTERVAL 1 DAY)');
    params.push(to);
  }
  if (account.role === 'operator') {
    clauses.push('d.bank_id = ?');
    params.push(account.bank_id);
  } else if (rawBankId) {
    const bankId = Number(rawBankId);
    if (!Number.isInteger(bankId) || bankId <= 0) throw createError(400, 'Bank sampah tidak valid.');
    clauses.push('d.bank_id = ?');
    params.push(bankId);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const confirmedWhere = `${where}${where ? ' AND' : 'WHERE'} d.status = 'confirmed'`;
  const [summaryRows, statusRows, categoryRows, monthlyRows, bankRows, transactionRows] = await Promise.all([
    pool.query(`
      SELECT COUNT(*) AS totalTransactions,
        SUM(d.status = 'confirmed') AS confirmedTransactions,
        SUM(d.status = 'pending') AS pendingTransactions,
        SUM(d.status = 'rejected') AS rejectedTransactions,
        COALESCE(SUM(CASE WHEN d.status = 'confirmed' THEN d.weight_kg ELSE 0 END), 0) AS totalWeightKg,
        COALESCE(SUM(CASE WHEN d.status = 'confirmed' THEN d.total_value ELSE 0 END), 0) AS totalValue
      FROM deposit_transactions d ${where}
    `, params),
    pool.query(`
      SELECT d.status, COUNT(*) AS count
      FROM deposit_transactions d ${where}
      GROUP BY d.status
    `, params),
    pool.query(`
      SELECT category.display_name AS category, d.waste_category AS categoryCode,
        COUNT(*) AS transactions, SUM(d.weight_kg) AS weightKg, SUM(d.total_value) AS totalValue
      FROM deposit_transactions d
      LEFT JOIN waste_categories category ON category.category_code = d.waste_category
      ${confirmedWhere}
      GROUP BY d.waste_category, category.display_name
      ORDER BY weightKg DESC
    `, params),
    pool.query(`
      SELECT DATE_FORMAT(d.transaction_date, '%Y-%m') AS month,
        COUNT(*) AS transactions, SUM(d.weight_kg) AS weightKg, SUM(d.total_value) AS totalValue
      FROM deposit_transactions d ${confirmedWhere}
      GROUP BY DATE_FORMAT(d.transaction_date, '%Y-%m')
      ORDER BY month
    `, params),
    pool.query(`
      SELECT bank.bank_id AS bankId, bank.bank_name AS bankName,
        COUNT(*) AS transactions, SUM(d.weight_kg) AS weightKg, SUM(d.total_value) AS totalValue
      FROM deposit_transactions d
      JOIN waste_banks bank ON bank.bank_id = d.bank_id
      ${confirmedWhere}
      GROUP BY bank.bank_id, bank.bank_name
      ORDER BY weightKg DESC
    `, params),
    pool.query(`
      SELECT d.transaction_id AS id, d.transaction_date AS date,
        customer.full_name AS customer, bank.bank_name AS bank,
        COALESCE(category.display_name, d.waste_category) AS category,
        d.weight_kg AS weightKg, d.price_per_kg AS pricePerKg,
        d.total_value AS totalValue, d.status
      FROM deposit_transactions d
      JOIN customers customer ON customer.customer_id = d.customer_id
      JOIN waste_banks bank ON bank.bank_id = d.bank_id
      LEFT JOIN waste_categories category ON category.category_code = d.waste_category
      ${where}
      ORDER BY d.transaction_date DESC
      LIMIT 1000
    `, params)
  ]);
  const summary = summaryRows[0][0];
  const toNumber = (row) => Object.fromEntries(
    Object.entries(row).map(([key, value]) => [key, value === null ? 0 : (typeof value === 'string' && !Number.isNaN(Number(value)) ? Number(value) : value)])
  );

  return {
    summary: toNumber(summary),
    statuses: statusRows[0].map((row) => ({ status: row.status, count: Number(row.count) })),
    byCategory: categoryRows[0].map(toNumber),
    byMonth: monthlyRows[0].map(toNumber),
    byBank: bankRows[0].map(toNumber),
    transactions: transactionRows[0].map(toNumber)
  };
}
