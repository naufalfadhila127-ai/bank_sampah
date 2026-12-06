CREATE TABLE IF NOT EXISTS accounts (
  account_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(190) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  phone_number VARCHAR(25) DEFAULT NULL,
  role ENUM('admin','operator','customer') NOT NULL,
  account_status ENUM('active','suspended') NOT NULL DEFAULT 'active',
  bank_id INT UNSIGNED DEFAULT NULL,
  customer_id INT UNSIGNED DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (account_id),
  UNIQUE KEY uq_account_email (email),
  UNIQUE KEY uq_account_customer (customer_id),
  KEY idx_account_role_status (role, account_status),
  KEY idx_account_bank (bank_id),
  CONSTRAINT fk_account_bank FOREIGN KEY (bank_id)
    REFERENCES waste_banks (bank_id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_account_customer FOREIGN KEY (customer_id)
    REFERENCES customers (customer_id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS waste_categories (
  category_code VARCHAR(40) NOT NULL,
  display_name VARCHAR(80) NOT NULL,
  description TEXT,
  unit VARCHAR(20) NOT NULL DEFAULT 'kg',
  acceptance_rules TEXT,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (category_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS bank_services (
  service_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  bank_id INT UNSIGNED NOT NULL,
  category_code VARCHAR(40) NOT NULL,
  price_per_kg DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  unit VARCHAR(20) NOT NULL DEFAULT 'kg',
  acceptance_rules TEXT,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (service_id),
  UNIQUE KEY uq_bank_category (bank_id, category_code),
  CONSTRAINT fk_bank_service_bank FOREIGN KEY (bank_id)
    REFERENCES waste_banks (bank_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_bank_service_category FOREIGN KEY (category_code)
    REFERENCES waste_categories (category_code) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS customer_wallets (
  customer_id INT UNSIGNED NOT NULL,
  bank_id INT UNSIGNED NOT NULL,
  balance DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (customer_id, bank_id),
  CONSTRAINT fk_wallet_customer FOREIGN KEY (customer_id)
    REFERENCES customers (customer_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_wallet_bank FOREIGN KEY (bank_id)
    REFERENCES waste_banks (bank_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT chk_wallet_balance_nonnegative CHECK (balance >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS withdrawal_requests (
  withdrawal_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  customer_id INT UNSIGNED NOT NULL,
  bank_id INT UNSIGNED NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  status ENUM('requested','approved','rejected','cancelled') NOT NULL DEFAULT 'requested',
  requested_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  processed_by_account_id INT UNSIGNED DEFAULT NULL,
  processed_at DATETIME DEFAULT NULL,
  notes VARCHAR(255) DEFAULT NULL,
  PRIMARY KEY (withdrawal_id),
  KEY idx_withdrawal_customer_date (customer_id, requested_at),
  KEY idx_withdrawal_bank_status (bank_id, status),
  CONSTRAINT fk_withdrawal_customer FOREIGN KEY (customer_id)
    REFERENCES customers (customer_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_withdrawal_bank FOREIGN KEY (bank_id)
    REFERENCES waste_banks (bank_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_withdrawal_processor FOREIGN KEY (processed_by_account_id)
    REFERENCES accounts (account_id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT chk_withdrawal_amount_positive CHECK (amount > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS wallet_ledger (
  ledger_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  customer_id INT UNSIGNED NOT NULL,
  bank_id INT UNSIGNED NOT NULL,
  transaction_id INT UNSIGNED DEFAULT NULL,
  withdrawal_id INT UNSIGNED DEFAULT NULL,
  entry_type ENUM('deposit_credit','withdrawal_debit','adjustment_credit','adjustment_debit') NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  memo VARCHAR(255) DEFAULT NULL,
  created_by_account_id INT UNSIGNED DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (ledger_id),
  UNIQUE KEY uq_ledger_transaction (transaction_id),
  UNIQUE KEY uq_ledger_withdrawal (withdrawal_id),
  KEY idx_ledger_customer_date (customer_id, created_at),
  CONSTRAINT fk_ledger_customer FOREIGN KEY (customer_id)
    REFERENCES customers (customer_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_ledger_bank FOREIGN KEY (bank_id)
    REFERENCES waste_banks (bank_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_ledger_transaction FOREIGN KEY (transaction_id)
    REFERENCES deposit_transactions (transaction_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_ledger_withdrawal FOREIGN KEY (withdrawal_id)
    REFERENCES withdrawal_requests (withdrawal_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_ledger_account FOREIGN KEY (created_by_account_id)
    REFERENCES accounts (account_id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT chk_ledger_amount_positive CHECK (amount > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS collection_schedules (
  schedule_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  bank_id INT UNSIGNED NOT NULL,
  schedule_type ENUM('deposit','pickup') NOT NULL,
  title VARCHAR(120) NOT NULL,
  location VARCHAR(255) NOT NULL,
  start_at DATETIME NOT NULL,
  end_at DATETIME DEFAULT NULL,
  notes VARCHAR(500) DEFAULT NULL,
  status ENUM('scheduled','cancelled','completed') NOT NULL DEFAULT 'scheduled',
  created_by_account_id INT UNSIGNED DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (schedule_id),
  KEY idx_schedule_bank_date (bank_id, start_at, status),
  CONSTRAINT fk_schedule_bank FOREIGN KEY (bank_id)
    REFERENCES waste_banks (bank_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_schedule_creator FOREIGN KEY (created_by_account_id)
    REFERENCES accounts (account_id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS pickup_requests (
  pickup_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  customer_id INT UNSIGNED NOT NULL,
  bank_id INT UNSIGNED NOT NULL,
  schedule_id INT UNSIGNED DEFAULT NULL,
  pickup_address VARCHAR(255) NOT NULL,
  requested_for DATETIME NOT NULL,
  notes VARCHAR(500) DEFAULT NULL,
  status ENUM('requested','scheduled','in_progress','completed','rejected','cancelled') NOT NULL DEFAULT 'requested',
  assigned_to_account_id INT UNSIGNED DEFAULT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (pickup_id),
  KEY idx_pickup_bank_status (bank_id, status, requested_for),
  KEY idx_pickup_customer_date (customer_id, created_at),
  CONSTRAINT fk_pickup_customer FOREIGN KEY (customer_id)
    REFERENCES customers (customer_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_pickup_bank FOREIGN KEY (bank_id)
    REFERENCES waste_banks (bank_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_pickup_schedule FOREIGN KEY (schedule_id)
    REFERENCES collection_schedules (schedule_id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_pickup_assignee FOREIGN KEY (assigned_to_account_id)
    REFERENCES accounts (account_id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS schedule_reminders (
  account_id INT UNSIGNED NOT NULL,
  schedule_id INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (account_id, schedule_id),
  CONSTRAINT fk_reminder_account FOREIGN KEY (account_id)
    REFERENCES accounts (account_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_reminder_schedule FOREIGN KEY (schedule_id)
    REFERENCES collection_schedules (schedule_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS notifications (
  notification_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  account_id INT UNSIGNED NOT NULL,
  notification_type VARCHAR(40) NOT NULL,
  title VARCHAR(150) NOT NULL,
  message VARCHAR(500) NOT NULL,
  related_id INT UNSIGNED DEFAULT NULL,
  read_at DATETIME DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (notification_id),
  KEY idx_notification_account_date (account_id, created_at, read_at),
  CONSTRAINT fk_notification_account FOREIGN KEY (account_id)
    REFERENCES accounts (account_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS education_articles (
  article_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  title VARCHAR(180) NOT NULL,
  slug VARCHAR(200) NOT NULL,
  category VARCHAR(60) NOT NULL DEFAULT 'Edukasi',
  summary VARCHAR(500) NOT NULL,
  content MEDIUMTEXT NOT NULL,
  is_published TINYINT(1) NOT NULL DEFAULT 0,
  author_account_id INT UNSIGNED DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (article_id),
  UNIQUE KEY uq_article_slug (slug),
  KEY idx_article_published_date (is_published, updated_at),
  CONSTRAINT fk_article_author FOREIGN KEY (author_account_id)
    REFERENCES accounts (account_id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT IGNORE INTO waste_categories (category_code, display_name, description, unit, acceptance_rules) VALUES
  ('plastik', 'Plastik', 'Botol, gelas, dan kemasan plastik yang dapat didaur ulang.', 'kg', 'Kosongkan isi, bilas bila perlu, dan pisahkan berdasarkan jenis.'),
  ('kertas', 'Kertas', 'Kertas HVS, koran, majalah, dan kertas campuran.', 'kg', 'Pastikan kering, bersih, dan tidak tercampur minyak.'),
  ('kardus', 'Kardus', 'Kardus dan karton kemasan.', 'kg', 'Lipat dan pastikan kering; lepaskan plastik atau styrofoam.'),
  ('logam', 'Logam', 'Besi, aluminium, kaleng, dan logam yang diterima bank.', 'kg', 'Pisahkan dari material lain dan pastikan aman untuk ditangani.'),
  ('kaca', 'Kaca', 'Botol dan wadah kaca yang masih dapat didaur ulang.', 'kg', 'Pisahkan berdasarkan warna dan bungkus pecahan dengan aman.'),
  ('organik', 'Organik', 'Sisa makanan dan bahan organik untuk kompos.', 'kg', 'Tidak menerima bahan kimia, plastik, atau benda tajam.'),
  ('minyak_jelantah', 'Minyak jelantah', 'Minyak goreng bekas yang dapat diolah kembali.', 'kg', 'Saring dan simpan dalam wadah tertutup; jangan dicampur air.'),
  ('lainnya', 'Lainnya', 'Material lain sesuai kebijakan masing-masing bank sampah.', 'kg', 'Hubungi bank sampah untuk memastikan material dapat diterima.');

INSERT IGNORE INTO bank_services (bank_id, category_code, price_per_kg, unit, acceptance_rules)
SELECT
  service.bank_id,
  service.waste_category,
  COALESCE(service.indicative_price_per_kg, 0),
  category.unit,
  service.notes
FROM waste_bank_services AS service
JOIN waste_categories AS category ON category.category_code = service.waste_category;
