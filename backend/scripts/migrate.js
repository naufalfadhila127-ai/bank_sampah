import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { pool } from '../src/db.js';

const migrations = [
  ['001_customers_and_deposits', new URL('../sql/001_customers_and_deposits.sql', import.meta.url)],
  ['002_operational_modules', new URL('../sql/002_operational_modules.sql', import.meta.url)],
  ['003_public_article_engagement', new URL('../sql/003_public_article_engagement.sql', import.meta.url)]
];

function splitStatements(sql) {
  const statements = [];
  let current = '';
  let quote = null;
  for (let index = 0; index < sql.length; index += 1) {
    const character = sql[index];
    if (quote) {
      current += character;
      if (character === '\\' && index + 1 < sql.length) {
        current += sql[index + 1];
        index += 1;
      } else if (character === quote) {
        if (sql[index + 1] === quote) {
          current += sql[index + 1];
          index += 1;
        } else {
          quote = null;
        }
      }
    } else if (character === '\'' || character === '"') {
      quote = character;
      current += character;
    } else if (character === ';') {
      if (current.trim()) statements.push(current.trim());
      current = '';
    } else {
      current += character;
    }
  }
  if (current.trim()) statements.push(current.trim());
  return statements;
}

async function ensureColumn(tableName, columnName, definition) {
  const [rows] = await pool.query(`
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?
  `, [tableName, columnName]);
  if (!rows.length) {
    await pool.query(`ALTER TABLE \`${tableName}\` ADD COLUMN \`${columnName}\` ${definition}`);
  }
}

async function ensureIndex(tableName, indexName, columns, unique = false) {
  const [rows] = await pool.query(`
    SELECT 1 FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?
  `, [tableName, indexName]);
  if (!rows.length) {
    await pool.query(`ALTER TABLE \`${tableName}\` ADD ${unique ? 'UNIQUE KEY' : 'KEY'} \`${indexName}\` (${columns})`);
  }
}

async function ensureForeignKey(tableName, constraintName, definition) {
  const [rows] = await pool.query(`
    SELECT 1 FROM information_schema.TABLE_CONSTRAINTS
    WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = ?
      AND CONSTRAINT_NAME = ? AND CONSTRAINT_TYPE = 'FOREIGN KEY'
  `, [tableName, constraintName]);
  if (!rows.length) {
    await pool.query(`ALTER TABLE \`${tableName}\` ADD CONSTRAINT \`${constraintName}\` ${definition}`);
  }
}

async function prepareOperationalColumns() {
  await ensureColumn('customers', 'home_bank_id', 'INT UNSIGNED DEFAULT NULL');
  await ensureColumn('customers', 'created_by_account_id', 'INT UNSIGNED DEFAULT NULL');
  await ensureIndex('customers', 'idx_customer_home_bank', '`home_bank_id`');
  await ensureForeignKey('customers', 'fk_customer_home_bank', 'FOREIGN KEY (`home_bank_id`) REFERENCES `waste_banks` (`bank_id`) ON DELETE SET NULL ON UPDATE CASCADE');
  await ensureForeignKey('customers', 'fk_customer_creator', 'FOREIGN KEY (`created_by_account_id`) REFERENCES `accounts` (`account_id`) ON DELETE SET NULL ON UPDATE CASCADE');

  await pool.query(`
    ALTER TABLE deposit_transactions
    MODIFY waste_category ENUM('plastik','kertas','kardus','logam','kaca','minyak_jelantah','organik','lainnya') NOT NULL
  `);
  await ensureColumn('deposit_transactions', 'price_per_kg', 'DECIMAL(12,2) NOT NULL DEFAULT 0.00');
  await ensureColumn('deposit_transactions', 'receipt_code', 'VARCHAR(40) DEFAULT NULL');
  await ensureColumn('deposit_transactions', 'created_by_account_id', 'INT UNSIGNED DEFAULT NULL');
  await ensureIndex('deposit_transactions', 'uq_deposit_receipt', '`receipt_code`', true);
  await ensureForeignKey('deposit_transactions', 'fk_deposit_account', 'FOREIGN KEY (`created_by_account_id`) REFERENCES `accounts` (`account_id`) ON DELETE SET NULL ON UPDATE CASCADE');

  await pool.query(`
    ALTER TABLE waste_bank_services
    MODIFY waste_category ENUM('plastik','kertas','kardus','logam','kaca','minyak_jelantah','organik','lainnya') NOT NULL
  `);
  await ensureColumn('waste_bank_services', 'unit', 'VARCHAR(20) NOT NULL DEFAULT \'kg\'');
  await ensureColumn('waste_bank_services', 'acceptance_rules', 'TEXT DEFAULT NULL');
  await ensureColumn('waste_bank_services', 'is_active', 'TINYINT(1) NOT NULL DEFAULT 1');
}

async function backfillOperationalData() {
  await pool.query(`
    UPDATE deposit_transactions
    SET receipt_code = CONCAT('SIBAS-', LPAD(transaction_id, 8, '0'))
    WHERE receipt_code IS NULL
  `);
  await pool.query(`
    UPDATE deposit_transactions
    SET price_per_kg = ROUND(total_value / weight_kg, 2)
    WHERE price_per_kg = 0 AND total_value > 0 AND weight_kg > 0
  `);
  await pool.query(`
    INSERT IGNORE INTO wallet_ledger
      (customer_id, bank_id, transaction_id, entry_type, amount, memo)
    SELECT customer_id, bank_id, transaction_id, 'deposit_credit', total_value,
      'Saldo awal dari setoran terkonfirmasi'
    FROM deposit_transactions
    WHERE status = 'confirmed' AND total_value > 0
  `);
  await pool.query(`
    INSERT INTO customer_wallets (customer_id, bank_id, balance)
    SELECT customer_id, bank_id,
      SUM(CASE WHEN entry_type IN ('deposit_credit', 'adjustment_credit') THEN amount ELSE -amount END)
    FROM wallet_ledger
    GROUP BY customer_id, bank_id
    HAVING SUM(CASE WHEN entry_type IN ('deposit_credit', 'adjustment_credit') THEN amount ELSE -amount END) >= 0
    ON DUPLICATE KEY UPDATE balance = VALUES(balance)
  `);
}

try {
  await pool.query('SELECT bank_id FROM waste_banks LIMIT 0');
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version VARCHAR(100) NOT NULL PRIMARY KEY,
      applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  for (const [version, url] of migrations) {
    const [existing] = await pool.query('SELECT version FROM schema_migrations WHERE version = ?', [version]);
    if (existing.length) continue;

    const migration = await readFile(fileURLToPath(url), 'utf8');
    const statements = splitStatements(migration);
    for (const statement of statements) {
      await pool.query(statement);
    }
    if (version === '002_operational_modules') {
      await prepareOperationalColumns();
      await backfillOperationalData();
    }
    await pool.query('INSERT INTO schema_migrations (version) VALUES (?)', [version]);
    console.log(`Migrasi ${version} berhasil diterapkan.`);
  }
} catch (error) {
  console.error('Migrasi gagal. Pastikan database bank_sampah sudah dibuat dan SQL awal sudah diimpor.', error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
