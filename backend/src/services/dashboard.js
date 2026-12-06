import { pool } from '../db.js';

export async function getDashboardSummary() {
  const [wasteRows, [bankRows], [customerRows]] = await Promise.all([
    pool.query(`
      SELECT
        COALESCE(SUM(weight_kg), 0) AS totalWasteKg,
        COUNT(*) AS totalTransactions
      FROM deposit_transactions
      WHERE status = 'confirmed'
    `),
    pool.query('SELECT COUNT(*) AS registeredBanks FROM waste_banks'),
    pool.query('SELECT COUNT(*) AS totalCustomers FROM customers')
  ]);
  const waste = wasteRows[0][0];

  return {
    totalWasteKg: Number(waste.totalWasteKg),
    registeredBanks: Number(bankRows[0].registeredBanks),
    totalCustomers: Number(customerRows[0].totalCustomers),
    totalTransactions: Number(waste.totalTransactions)
  };
}

export async function getMonthlyWaste() {
  const [rows] = await pool.query(`
    SELECT
      DATE_FORMAT(transaction_date, '%Y-%m') AS month,
      SUM(weight_kg) AS totalKg
    FROM deposit_transactions
    WHERE status = 'confirmed'
      AND transaction_date >= DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 11 MONTH), '%Y-%m-01')
    GROUP BY DATE_FORMAT(transaction_date, '%Y-%m')
    ORDER BY month
  `);

  return rows.map((row) => ({ month: row.month, totalKg: Number(row.totalKg) }));
}

export async function getDistrictSummary() {
  const [rows] = await pool.query(`
    SELECT district, COUNT(*) AS bankCount
    FROM (
      SELECT district FROM waste_banks
      UNION ALL
      SELECT district FROM collection_sites WHERE site_type = 'TPS3R'
    ) AS locations
    WHERE district IS NOT NULL AND district <> ''
    GROUP BY district
    ORDER BY bankCount DESC, district
  `);

  return rows.map((row) => ({ district: row.district, bankCount: Number(row.bankCount) }));
}

export async function getDistricts() {
  const [rows] = await pool.query(`
    SELECT district FROM waste_banks WHERE district IS NOT NULL AND district <> ''
    UNION
    SELECT district FROM collection_sites
    WHERE site_type = 'TPS3R' AND district IS NOT NULL AND district <> ''
    ORDER BY district
  `);

  return rows.map((row) => row.district);
}
