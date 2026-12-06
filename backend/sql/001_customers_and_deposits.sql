CREATE TABLE IF NOT EXISTS customers (
  customer_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  customer_number VARCHAR(30) NOT NULL,
  full_name VARCHAR(100) NOT NULL,
  phone_number VARCHAR(25) DEFAULT NULL,
  district VARCHAR(80) DEFAULT NULL,
  kelurahan VARCHAR(80) DEFAULT NULL,
  joined_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (customer_id),
  UNIQUE KEY uq_customer_number (customer_number),
  KEY idx_customer_district (district)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS deposit_transactions (
  transaction_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  customer_id INT UNSIGNED NOT NULL,
  bank_id INT UNSIGNED NOT NULL,
  transaction_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  waste_category ENUM('plastik','kertas','kardus','logam','kaca','minyak_jelantah','lainnya') NOT NULL,
  weight_kg DECIMAL(10,2) NOT NULL,
  total_value DECIMAL(12,2) DEFAULT NULL,
  status ENUM('pending','confirmed','rejected') NOT NULL DEFAULT 'pending',
  notes VARCHAR(255) DEFAULT NULL,
  PRIMARY KEY (transaction_id),
  KEY idx_deposit_date_status (transaction_date, status),
  KEY idx_deposit_customer (customer_id),
  KEY idx_deposit_bank (bank_id),
  CONSTRAINT fk_deposit_customer FOREIGN KEY (customer_id)
    REFERENCES customers (customer_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_deposit_bank FOREIGN KEY (bank_id)
    REFERENCES waste_banks (bank_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT chk_deposit_weight_positive CHECK (weight_kg > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
