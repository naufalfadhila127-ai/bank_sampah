import { pool } from '../db.js';

const DEPOSIT_DETAILS = `
  SELECT d.transaction_id AS id, d.customer_id AS customerId, d.bank_id AS bankId,
    c.full_name AS customerName, b.bank_name AS bankName,
    d.transaction_date AS transactionDate, d.waste_category AS categoryCode,
    category.display_name AS categoryName, d.weight_kg AS weightKg,
    d.price_per_kg AS pricePerKg, d.total_value AS totalValue,
    d.status, d.receipt_code AS receiptCode, d.notes
  FROM deposit_transactions d
  JOIN customers c ON c.customer_id = d.customer_id
  JOIN waste_banks b ON b.bank_id = d.bank_id
  LEFT JOIN waste_categories category ON category.category_code = d.waste_category
`;

function createError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function toDeposit(row) {
  return {
    ...row,
    id: Number(row.id),
    customerId: Number(row.customerId),
    bankId: Number(row.bankId),
    weightKg: Number(row.weightKg),
    pricePerKg: Number(row.pricePerKg),
    totalValue: Number(row.totalValue)
  };
}

async function notifyCustomer(connection, customerId, type, title, message, relatedId) {
  const [accounts] = await connection.query(`
    SELECT account_id FROM accounts
    WHERE customer_id = ? AND role = 'customer' AND account_status = 'active'
    LIMIT 1
  `, [customerId]);
  if (!accounts.length) return;
  await connection.query(`
    INSERT INTO notifications (account_id, notification_type, title, message, related_id)
    VALUES (?, ?, ?, ?, ?)
  `, [accounts[0].account_id, type, title, message, relatedId]);
}

export async function listDeposits({ account, status, search, from, to }) {
  const clauses = [];
  const params = [];
  if (account.role === 'operator') {
    clauses.push('d.bank_id = ?');
    params.push(account.bank_id);
  }
  if (status) {
    clauses.push('d.status = ?');
    params.push(status);
  }
  if (from) {
    clauses.push('d.transaction_date >= ?');
    params.push(`${from} 00:00:00`);
  }
  if (to) {
    clauses.push('d.transaction_date < DATE_ADD(?, INTERVAL 1 DAY)');
    params.push(to);
  }
  if (search) {
    clauses.push('(c.full_name LIKE ? OR c.customer_number LIKE ? OR d.receipt_code LIKE ?)');
    const term = `%${search}%`;
    params.push(term, term, term);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const [rows] = await pool.query(`${DEPOSIT_DETAILS} ${where} ORDER BY d.transaction_date DESC LIMIT 300`, params);
  return rows.map(toDeposit);
}

export async function createDeposit({ account, customerId, categoryCode, weightKg }) {
  const customer = Number(customerId);
  const weight = Number(weightKg);
  if (!Number.isInteger(customer) || customer <= 0) throw createError(400, 'Nasabah tidak valid.');
  if (!Number.isFinite(weight) || weight <= 0 || weight > 1000000) {
    throw createError(400, 'Berat setoran harus lebih dari 0 dan maksimal 1.000.000 kg.');
  }
  if (typeof categoryCode !== 'string' || !categoryCode.trim()) {
    throw createError(400, 'Jenis sampah wajib dipilih.');
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [customers] = await connection.query('SELECT customer_id FROM customers WHERE customer_id = ? LIMIT 1', [customer]);
    if (!customers.length) throw createError(404, 'Nasabah tidak ditemukan.');
    const [banks] = await connection.query(`
      SELECT bank_id FROM waste_banks
      WHERE bank_id = ? AND operational_status = 'aktif'
      LIMIT 1
    `, [account.bank_id]);
    if (!banks.length) throw createError(409, 'Bank sampah belum berstatus aktif.');
    const [services] = await connection.query(`
      SELECT service.price_per_kg, service.unit, category.display_name
      FROM bank_services service
      JOIN waste_categories category ON category.category_code = service.category_code
      WHERE service.bank_id = ? AND service.category_code = ?
        AND service.is_active = 1 AND category.is_active = 1
      LIMIT 1
    `, [account.bank_id, categoryCode.trim()]);
    if (!services.length) throw createError(409, 'Jenis sampah tidak diterima atau belum memiliki harga di bank ini.');
    const service = services[0];
    if (service.unit !== 'kg') throw createError(400, 'Kategori ini menggunakan satuan non-kg dan belum dapat dicatat sebagai setoran berat.');

    const [result] = await connection.query(`
      INSERT INTO deposit_transactions
        (customer_id, bank_id, waste_category, weight_kg, price_per_kg, total_value, status, created_by_account_id)
      VALUES (?, ?, ?, ?, ?, ROUND(CAST(? AS DECIMAL(10,2)) * CAST(? AS DECIMAL(12,2)), 2), 'pending', ?)
    `, [
      customer,
      account.bank_id,
      categoryCode.trim(),
      weight,
      service.price_per_kg,
      weight,
      service.price_per_kg,
      account.account_id
    ]);
    const id = Number(result.insertId);
    const receiptCode = `SIBAS-${String(id).padStart(8, '0')}`;
    await connection.query('UPDATE deposit_transactions SET receipt_code = ? WHERE transaction_id = ?', [receiptCode, id]);
    const [rows] = await connection.query(`${DEPOSIT_DETAILS} WHERE d.transaction_id = ?`, [id]);
    await connection.commit();
    return toDeposit(rows[0]);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function updateDepositStatus({ account, transactionId, status, notes }) {
  const id = Number(transactionId);
  if (!Number.isInteger(id) || id <= 0) throw createError(400, 'Nomor transaksi tidak valid.');
  if (!['confirmed', 'rejected'].includes(status)) throw createError(400, 'Status transaksi tidak valid.');

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.query(`
      SELECT transaction_id, customer_id, bank_id, total_value, status
      FROM deposit_transactions
      WHERE transaction_id = ?
      FOR UPDATE
    `, [id]);
    const transaction = rows[0];
    if (!transaction) throw createError(404, 'Transaksi tidak ditemukan.');
    if (account.role === 'operator' && Number(transaction.bank_id) !== account.bank_id) {
      throw createError(403, 'Transaksi ini bukan milik bank yang ditugaskan.');
    }
    if (transaction.status !== 'pending') throw createError(409, 'Transaksi ini sudah diproses.');

    await connection.query(`
      UPDATE deposit_transactions SET status = ?, notes = COALESCE(?, notes)
      WHERE transaction_id = ?
    `, [status, notes?.trim() || null, id]);

    if (status === 'confirmed') {
      const amount = Number(transaction.total_value);
      if (amount <= 0) throw createError(409, 'Nilai transaksi harus lebih dari nol untuk dikreditkan.');
      await connection.query(`
        INSERT INTO customer_wallets (customer_id, bank_id, balance)
        VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE balance = balance + VALUES(balance)
      `, [transaction.customer_id, transaction.bank_id, amount]);
      await connection.query(`
        INSERT INTO wallet_ledger
          (customer_id, bank_id, transaction_id, entry_type, amount, memo, created_by_account_id)
        VALUES (?, ?, ?, 'deposit_credit', ?, 'Setoran sampah terkonfirmasi', ?)
      `, [transaction.customer_id, transaction.bank_id, id, amount, account.account_id]);
    }

    await notifyCustomer(
      connection,
      transaction.customer_id,
      'deposit',
      status === 'confirmed' ? 'Setoran berhasil dikonfirmasi' : 'Setoran ditolak',
      status === 'confirmed'
        ? `Nilai setoran sebesar Rp${Number(transaction.total_value).toLocaleString('id-ID')} telah masuk ke saldo.`
        : 'Setoran sampah Anda ditolak. Silakan hubungi bank sampah untuk informasi lebih lanjut.',
      id
    );
    const [updated] = await connection.query(`${DEPOSIT_DETAILS} WHERE d.transaction_id = ?`, [id]);
    await connection.commit();
    return toDeposit(updated[0]);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function getWallet(customerId) {
  const [walletRows] = await pool.query(`
    SELECT w.bank_id AS bankId, b.bank_name AS bankName, w.balance
    FROM customer_wallets w
    JOIN waste_banks b ON b.bank_id = w.bank_id
    WHERE w.customer_id = ?
    ORDER BY b.bank_name
  `, [customerId]);
  const [pendingRows] = await pool.query(`
    SELECT bank_id AS bankId, SUM(amount) AS pendingAmount
    FROM withdrawal_requests
    WHERE customer_id = ? AND status = 'requested'
    GROUP BY bank_id
  `, [customerId]);
  const pendingByBank = new Map(pendingRows.map((row) => [Number(row.bankId), Number(row.pendingAmount)]));
  const balances = walletRows.map((row) => ({
    bankId: Number(row.bankId),
    bankName: row.bankName,
    balance: Number(row.balance),
    pendingWithdrawals: pendingByBank.get(Number(row.bankId)) || 0,
    availableBalance: Math.max(0, Number(row.balance) - (pendingByBank.get(Number(row.bankId)) || 0))
  }));
  const totalBalance = balances.reduce((sum, row) => sum + row.balance, 0);

  return {
    totalBalance,
    totalIncome: await getTotalIncome(customerId),
    balances
  };
}

async function getTotalIncome(customerId) {
  const [rows] = await pool.query(`
    SELECT COALESCE(SUM(amount), 0) AS totalIncome
    FROM wallet_ledger
    WHERE customer_id = ? AND entry_type = 'deposit_credit'
  `, [customerId]);
  return Number(rows[0].totalIncome);
}

export async function getWalletLedger(customerId) {
  const [rows] = await pool.query(`
    SELECT l.ledger_id AS id, l.bank_id AS bankId, b.bank_name AS bankName,
      l.entry_type AS entryType, l.amount, l.memo, l.created_at AS createdAt,
      d.receipt_code AS receiptCode, d.waste_category AS categoryCode,
      c.display_name AS categoryName
    FROM wallet_ledger l
    JOIN waste_banks b ON b.bank_id = l.bank_id
    LEFT JOIN deposit_transactions d ON d.transaction_id = l.transaction_id
    LEFT JOIN waste_categories c ON c.category_code = d.waste_category
    WHERE l.customer_id = ?
    ORDER BY l.created_at DESC
    LIMIT 200
  `, [customerId]);
  return rows.map((row) => ({ ...row, amount: Number(row.amount), bankId: Number(row.bankId) }));
}

export async function listCustomerTransactions(customerId) {
  const [rows] = await pool.query(`
    SELECT d.transaction_id AS id, 'deposit' AS type, d.transaction_date AS eventDate,
      COALESCE(category.display_name, d.waste_category) AS category,
      d.waste_category AS categoryCode, d.weight_kg AS weightKg,
      d.price_per_kg AS pricePerKg, d.total_value AS amount,
      d.status, d.receipt_code AS receiptCode, b.bank_name AS bankName
    FROM deposit_transactions d
    JOIN waste_banks b ON b.bank_id = d.bank_id
    LEFT JOIN waste_categories category ON category.category_code = d.waste_category
    WHERE d.customer_id = ?
    UNION ALL
    SELECT w.withdrawal_id AS id, 'withdrawal' AS type, w.requested_at AS eventDate,
      NULL AS category, NULL AS categoryCode, NULL AS weightKg, NULL AS pricePerKg,
      w.amount, w.status, NULL AS receiptCode,
      b.bank_name AS bankName
    FROM withdrawal_requests w
    JOIN waste_banks b ON b.bank_id = w.bank_id
    WHERE w.customer_id = ?
    ORDER BY eventDate DESC
    LIMIT 200
  `, [customerId, customerId]);
  return rows.map((row) => ({
    ...row,
    id: Number(row.id),
    weightKg: row.weightKg === null ? null : Number(row.weightKg),
    pricePerKg: row.pricePerKg === null ? null : Number(row.pricePerKg),
    amount: Number(row.amount)
  }));
}

export async function requestWithdrawal({ account, bankId, amount }) {
  const bank = Number(bankId);
  const value = Number(amount);
  if (!Number.isInteger(bank) || bank <= 0) throw createError(400, 'Bank sampah wajib dipilih.');
  if (!Number.isFinite(value) || value <= 0 || value > 1000000000) {
    throw createError(400, 'Jumlah penarikan harus lebih dari nol.');
  }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [walletRows] = await connection.query(`
      SELECT balance FROM customer_wallets
      WHERE customer_id = ? AND bank_id = ?
      FOR UPDATE
    `, [account.customer_id, bank]);
    const balance = Number(walletRows[0]?.balance || 0);
    const [pendingRows] = await connection.query(`
      SELECT COALESCE(SUM(amount), 0) AS pendingAmount
      FROM withdrawal_requests
      WHERE customer_id = ? AND bank_id = ? AND status = 'requested'
    `, [account.customer_id, bank]);
    if (value > balance - Number(pendingRows[0].pendingAmount)) {
      throw createError(409, 'Saldo tersedia tidak mencukupi untuk jumlah tersebut.');
    }
    const [result] = await connection.query(`
      INSERT INTO withdrawal_requests (customer_id, bank_id, amount)
      VALUES (?, ?, ?)
    `, [account.customer_id, bank, value]);
    await connection.commit();
    return { id: Number(result.insertId), status: 'requested', amount: value };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function listWithdrawals({ account, status }) {
  const clauses = [];
  const params = [];
  if (account.role === 'customer') {
    clauses.push('w.customer_id = ?');
    params.push(account.customer_id);
  } else if (account.role === 'operator') {
    clauses.push('w.bank_id = ?');
    params.push(account.bank_id);
  }
  if (status) {
    clauses.push('w.status = ?');
    params.push(status);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const [rows] = await pool.query(`
    SELECT w.withdrawal_id AS id, w.customer_id AS customerId, c.full_name AS customerName,
      w.bank_id AS bankId, b.bank_name AS bankName, w.amount, w.status,
      w.requested_at AS requestedAt, w.processed_at AS processedAt, w.notes
    FROM withdrawal_requests w
    JOIN customers c ON c.customer_id = w.customer_id
    JOIN waste_banks b ON b.bank_id = w.bank_id
    ${where}
    ORDER BY w.requested_at DESC
    LIMIT 300
  `, params);
  return rows.map((row) => ({ ...row, id: Number(row.id), customerId: Number(row.customerId), bankId: Number(row.bankId), amount: Number(row.amount) }));
}

export async function processWithdrawal({ account, withdrawalId, status, notes }) {
  const id = Number(withdrawalId);
  if (!Number.isInteger(id) || id <= 0) throw createError(400, 'Nomor penarikan tidak valid.');
  if (!['approved', 'rejected'].includes(status)) throw createError(400, 'Status penarikan tidak valid.');
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.query(`
      SELECT withdrawal_id, customer_id, bank_id, amount, status
      FROM withdrawal_requests WHERE withdrawal_id = ? FOR UPDATE
    `, [id]);
    const withdrawal = rows[0];
    if (!withdrawal) throw createError(404, 'Permintaan penarikan tidak ditemukan.');
    if (account.role === 'operator' && Number(withdrawal.bank_id) !== account.bank_id) {
      throw createError(403, 'Permintaan ini bukan milik bank yang ditugaskan.');
    }
    if (withdrawal.status !== 'requested') throw createError(409, 'Permintaan ini sudah diproses.');

    if (status === 'approved') {
      const [walletRows] = await connection.query(`
        SELECT balance FROM customer_wallets
        WHERE customer_id = ? AND bank_id = ? FOR UPDATE
      `, [withdrawal.customer_id, withdrawal.bank_id]);
      const balance = Number(walletRows[0]?.balance || 0);
      if (balance < Number(withdrawal.amount)) {
        throw createError(409, 'Saldo saat ini tidak mencukupi untuk menyetujui penarikan.');
      }
      await connection.query(`
        UPDATE customer_wallets SET balance = balance - ?
        WHERE customer_id = ? AND bank_id = ?
      `, [withdrawal.amount, withdrawal.customer_id, withdrawal.bank_id]);
      await connection.query(`
        INSERT INTO wallet_ledger
          (customer_id, bank_id, withdrawal_id, entry_type, amount, memo, created_by_account_id)
        VALUES (?, ?, ?, 'withdrawal_debit', ?, 'Penarikan saldo disetujui', ?)
      `, [withdrawal.customer_id, withdrawal.bank_id, id, withdrawal.amount, account.account_id]);
    }

    await connection.query(`
      UPDATE withdrawal_requests
      SET status = ?, notes = COALESCE(?, notes), processed_by_account_id = ?, processed_at = NOW()
      WHERE withdrawal_id = ?
    `, [status, notes?.trim() || null, account.account_id, id]);
    await notifyCustomer(
      connection,
      withdrawal.customer_id,
      'withdrawal',
      status === 'approved' ? 'Penarikan saldo disetujui' : 'Penarikan saldo ditolak',
      status === 'approved'
        ? `Penarikan sebesar Rp${Number(withdrawal.amount).toLocaleString('id-ID')} telah diproses.`
        : 'Permintaan penarikan Anda ditolak. Silakan hubungi bank sampah.',
      id
    );
    await connection.commit();
    return { id, status, amount: Number(withdrawal.amount) };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function adjustWallet({ account, customerId, bankId, direction, amount, memo }) {
  const customer = Number(customerId);
  const bank = Number(bankId);
  const value = Number(amount);
  if (!Number.isInteger(customer) || customer <= 0 || !Number.isInteger(bank) || bank <= 0) {
    throw createError(400, 'Nasabah dan bank sampah wajib dipilih.');
  }
  if (!['credit', 'debit'].includes(direction) || !Number.isFinite(value) || value <= 0) {
    throw createError(400, 'Arah dan jumlah penyesuaian saldo tidak valid.');
  }
  if (typeof memo !== 'string' || memo.trim().length < 4 || memo.length > 255) {
    throw createError(400, 'Alasan penyesuaian saldo wajib diisi (4–255 karakter).');
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.query(`
      INSERT INTO customer_wallets (customer_id, bank_id, balance) VALUES (?, ?, 0)
      ON DUPLICATE KEY UPDATE balance = balance
    `, [customer, bank]);
    const [walletRows] = await connection.query(`
      SELECT balance FROM customer_wallets
      WHERE customer_id = ? AND bank_id = ? FOR UPDATE
    `, [customer, bank]);
    const balance = Number(walletRows[0].balance);
    if (direction === 'debit' && balance < value) throw createError(409, 'Saldo nasabah tidak mencukupi untuk koreksi debit.');
    await connection.query(`
      UPDATE customer_wallets SET balance = balance ${direction === 'credit' ? '+' : '-'} ?
      WHERE customer_id = ? AND bank_id = ?
    `, [value, customer, bank]);
    await connection.query(`
      INSERT INTO wallet_ledger
        (customer_id, bank_id, entry_type, amount, memo, created_by_account_id)
      VALUES (?, ?, ?, ?, ?, ?)
    `, [customer, bank, direction === 'credit' ? 'adjustment_credit' : 'adjustment_debit', value, memo.trim(), account.account_id]);
    await connection.commit();
    return { customerId: customer, bankId: bank, balance: balance + (direction === 'credit' ? value : -value) };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
