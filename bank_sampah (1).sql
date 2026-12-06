-- phpMyAdmin SQL Dump
-- version 5.2.3
-- https://www.phpmyadmin.net/
--
-- Host: localhost:3306
-- Generation Time: Dec 05, 2026 at 01:07 AM
-- Server version: 8.4.3
-- PHP Version: 8.3.33

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `bank_sampah`
--

-- --------------------------------------------------------

--
-- Table structure for table `collection_sites`
--

CREATE TABLE `collection_sites` (
  `site_id` int UNSIGNED NOT NULL,
  `site_name` varchar(150) NOT NULL,
  `site_type` enum('TPS','TPS3R','TPST','TPA','rumah_kompos','lainnya') NOT NULL,
  `address` varchar(255) NOT NULL,
  `district` varchar(80) DEFAULT NULL,
  `kelurahan` varchar(80) DEFAULT NULL,
  `operational_status` enum('aktif','tidak_aktif','perlu_verifikasi','Available') NOT NULL DEFAULT 'perlu_verifikasi',
  `notes` text,
  `created_by` int UNSIGNED DEFAULT NULL,
  `location` point NOT NULL SRID 4326
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

--
-- Dumping data for table `collection_sites`
--

INSERT INTO `collection_sites` (`site_id`, `site_name`, `site_type`, `address`, `district`, `kelurahan`, `operational_status`, `notes`, `created_by`, `location`) VALUES
(1, 'TPS3R Kawa Begawe Selindung', 'TPS3R', 'Kelurahan Selindung, Kecamatan Gabek, Pangkalpinang', 'Gabek', 'Selindung', 'Available', 'Stanby saat jam kerja', NULL, 0xe61000000101000000d7a3703d0a875a40cdcccccccccc00c0),
(2, 'TPA Parit Enam', 'TPA', 'Kelurahan Bacang, Kecamatan Bukit Intan, Pangkalpinang', 'Bukit Intan', 'Bacang', 'Available', 'Stanby saat jam kerja', NULL, 0xe6100000010100000048e17a14ae875a400ad7a3703d0a01c0),
(3, 'TPS3R Gedung Nasional', 'TPS3R', 'Kawasan Gedung Nasional, Pangkalpinang', 'Taman Sari', 'Gedung Nasional', 'Available', 'Stanby saat jam kerja', NULL, 0xe610000001010000006666666666865a40f6285c8fc2f500c0),
(4, 'TPS3R Ketapang', 'TPS3R', 'Kelurahan Ketapang, Pangkalpinang', 'Pangkalbalam', 'Ketapang', 'Available', 'Stanby saat jam kerja', NULL, 0xe61000000101000000b81e85eb51885a40e17a14ae47e100c0);

-- --------------------------------------------------------

--
-- Table structure for table `users`
--

CREATE TABLE `users` (
  `user_id` int UNSIGNED NOT NULL,
  `full_name` varchar(100) NOT NULL,
  `phone_number` varchar(25) DEFAULT NULL,
  `role` enum('admin','petugas','masyarakat') NOT NULL DEFAULT 'masyarakat',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

--
-- Dumping data for table `users`
--

INSERT INTO `users` (`user_id`, `full_name`, `phone_number`, `role`, `created_at`) VALUES
(1, 'Administrator Sistem', '0813774076678', 'admin', '2026-11-03 01:00:55'),
(2, 'Andi Wahyudi', '082268697716', 'petugas', '2026-11-03 01:00:55'),
(3, 'Naufal Fadhila', '081374096658', 'masyarakat', '2026-11-03 01:00:55');

-- --------------------------------------------------------

--
-- Table structure for table `waste_banks`
--

CREATE TABLE `waste_banks` (
  `bank_id` int UNSIGNED NOT NULL,
  `bank_name` varchar(150) NOT NULL,
  `bank_type` enum('induk','unit','komunitas','lainnya') NOT NULL DEFAULT 'unit',
  `address` varchar(255) NOT NULL,
  `district` varchar(80) DEFAULT NULL,
  `kelurahan` varchar(80) DEFAULT NULL,
  `contact_phone` varchar(25) DEFAULT NULL,
  `service_hours` varchar(120) DEFAULT NULL,
  `operational_status` enum('aktif','tidak_aktif','perlu_verifikasi') NOT NULL DEFAULT 'perlu_verifikasi',
  `notes` text,
  `location` point NOT NULL SRID 4326
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

--
-- Dumping data for table `waste_banks`
--

INSERT INTO `waste_banks` (`bank_id`, `bank_name`, `bank_type`, `address`, `district`, `kelurahan`, `contact_phone`, `service_hours`, `operational_status`, `notes`, `location`) VALUES
(1, 'Bank Sampah Pangkalpinang (Bank PAPIN)', 'induk', 'Jl. Basuki Rahmat, Kelurahan Sriwijaya, Pangkalpinang', 'Girimaya', 'Sriwijaya', '081234567890', '08.00 - 15.00 WIB', 'aktif', 'Alamat berdasarkan sumber publik; koordinat telah diverifikasi.', 0xe6100000010100000048e17a14ae875a400ad7a3703d0a01c0),
(2, 'Bank Sampah Unit Sejahtera', 'unit', 'Jl. Merdeka No. 10, Pangkalpinang', 'Taman Sari', 'Gedung Nasional', '081987654321', '08.00 - 14.00 WIB', 'aktif', 'Melayani tabungan sampah warga sekitar.', 0xe61000000101000000d7a3703d0a875a40f6285c8fc2f500c0),
(3, 'Bank Sampah Komunitas Bersih Mandiri', 'komunitas', 'Jl. Ahmad Yani, Pangkalpinang', 'Rangkui', 'Asam', '081311223344', '09.00 - 16.00 WIB', 'aktif', 'Melayani pengumpulan sampah komunitas.', 0xe61000000101000000b81e85eb51885a401f85eb51b81e01c0);

-- --------------------------------------------------------

--
-- Table structure for table `waste_bank_services`
--

CREATE TABLE `waste_bank_services` (
  `service_id` int UNSIGNED NOT NULL,
  `bank_id` int UNSIGNED NOT NULL,
  `waste_category` enum('plastik','kertas','kardus','logam','kaca','minyak_jelantah','lainnya') NOT NULL,
  `indicative_price_per_kg` decimal(12,2) DEFAULT NULL,
  `notes` varchar(255) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

--
-- Dumping data for table `waste_bank_services`
--

INSERT INTO `waste_bank_services` (`service_id`, `bank_id`, `waste_category`, `indicative_price_per_kg`, `notes`) VALUES
(1, 1, 'plastik', 2500.00, 'Harga dapat berubah sewaktu-waktu sesuai pasaran'),
(2, 1, 'kertas', 1500.00, 'Kertas koran dan HVS bersih'),
(3, 1, 'kardus', 2000.00, 'Kardus dalam kondisi kering'),
(4, 2, 'plastik', 2000.00, 'Menerima botol plastik kemasan'),
(5, 2, 'logam', 5000.00, 'Besi dan kaleng aluminium');

-- --------------------------------------------------------

--
-- Table structure for table `waste_points`
--

CREATE TABLE `waste_points` (
  `waste_id` int UNSIGNED NOT NULL,
  `waste_type` enum('organik','anorganik','campuran','residu','B3_rumah_tangga','lainnya') NOT NULL DEFAULT 'campuran',
  `estimated_volume_kg` decimal(10,2) DEFAULT NULL,
  `status` enum('dilaporkan','diverifikasi','dalam_penanganan','selesai') NOT NULL DEFAULT 'dilaporkan',
  `description` text,
  `reported_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `location` point NOT NULL SRID 4326,
  `reporter_id` int UNSIGNED DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

--
-- Dumping data for table `waste_points`
--

INSERT INTO `waste_points` (`waste_id`, `waste_type`, `estimated_volume_kg`, `status`, `description`, `reported_at`, `location`, `reporter_id`) VALUES
(1, 'campuran', 15.00, 'dilaporkan', 'Tumpukan sampah sementara di pinggir jalan utama.', '2026-11-03 09:21:56', 0xe610000001010000008fc2f5285c875a4000000000000001c0, 3),
(2, 'anorganik', 8.50, 'diverifikasi', 'Botol plastik dan kemasan sachet menumpuk dekat fasilitas umum.', '2026-11-03 09:21:56', 0xe610000001010000000000000000885a4014ae47e17a1401c0, 3);

-- --------------------------------------------------------

--
-- Table structure for table `waste_reports`
--

CREATE TABLE `waste_reports` (
  `report_id` int UNSIGNED NOT NULL,
  `waste_id` int UNSIGNED NOT NULL,
  `reporter_id` int UNSIGNED DEFAULT NULL,
  `report_date` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `report_status` enum('baru','diverifikasi','ditindaklanjuti','ditutup') NOT NULL DEFAULT 'baru',
  `notes` text
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

--
-- Dumping data for table `waste_reports`
--

INSERT INTO `waste_reports` (`report_id`, `waste_id`, `reporter_id`, `report_date`, `report_status`, `notes`) VALUES
(1, 1, 3, '2026-11-03 09:23:58', 'baru', 'Laporan terkait titik tumpukan sampah pertama.'),
(2, 2, 3, '2026-11-03 09:23:58', 'diverifikasi', 'Laporan titik sampah anorganik telah dicek oleh petugas.');

--
-- Indexes for dumped tables
--

--
-- Indexes for table `collection_sites`
--
ALTER TABLE `collection_sites`
  ADD PRIMARY KEY (`site_id`),
  ADD SPATIAL KEY `idx_collection_location` (`location`),
  ADD KEY `idx_collection_type_status` (`site_type`,`operational_status`),
  ADD KEY `fk_collection_user` (`created_by`);

--
-- Indexes for table `users`
--
ALTER TABLE `users`
  ADD PRIMARY KEY (`user_id`);

--
-- Indexes for table `waste_banks`
--
ALTER TABLE `waste_banks`
  ADD PRIMARY KEY (`bank_id`),
  ADD SPATIAL KEY `idx_bank_location` (`location`),
  ADD KEY `idx_bank_status` (`operational_status`);

--
-- Indexes for table `waste_bank_services`
--
ALTER TABLE `waste_bank_services`
  ADD PRIMARY KEY (`service_id`),
  ADD UNIQUE KEY `uq_bank_waste_category` (`bank_id`,`waste_category`);

--
-- Indexes for table `waste_points`
--
ALTER TABLE `waste_points`
  ADD PRIMARY KEY (`waste_id`),
  ADD KEY `fk_waste_reporter` (`reporter_id`),
  ADD SPATIAL KEY `idx_waste_location` (`location`),
  ADD KEY `idx_waste_status` (`status`),
  ADD KEY `idx_waste_reported_at` (`reported_at`);

--
-- Indexes for table `waste_reports`
--
ALTER TABLE `waste_reports`
  ADD PRIMARY KEY (`report_id`),
  ADD KEY `fk_report_waste` (`waste_id`),
  ADD KEY `fk_report_user` (`reporter_id`),
  ADD KEY `idx_report_date_status` (`report_date`,`report_status`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `collection_sites`
--
ALTER TABLE `collection_sites`
  MODIFY `site_id` int UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `users`
--
ALTER TABLE `users`
  MODIFY `user_id` int UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT for table `waste_banks`
--
ALTER TABLE `waste_banks`
  MODIFY `bank_id` int UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT for table `waste_bank_services`
--
ALTER TABLE `waste_bank_services`
  MODIFY `service_id` int UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=6;

--
-- AUTO_INCREMENT for table `waste_points`
--
ALTER TABLE `waste_points`
  MODIFY `waste_id` int UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `waste_reports`
--
ALTER TABLE `waste_reports`
  MODIFY `report_id` int UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `collection_sites`
--
ALTER TABLE `collection_sites`
  ADD CONSTRAINT `fk_collection_user` FOREIGN KEY (`created_by`) REFERENCES `users` (`user_id`) ON DELETE SET NULL ON UPDATE CASCADE;

--
-- Constraints for table `waste_bank_services`
--
ALTER TABLE `waste_bank_services`
  ADD CONSTRAINT `fk_service_bank` FOREIGN KEY (`bank_id`) REFERENCES `waste_banks` (`bank_id`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Constraints for table `waste_points`
--
ALTER TABLE `waste_points`
  ADD CONSTRAINT `fk_waste_reporter` FOREIGN KEY (`reporter_id`) REFERENCES `users` (`user_id`) ON DELETE SET NULL ON UPDATE CASCADE;

--
-- Constraints for table `waste_reports`
--
ALTER TABLE `waste_reports`
  ADD CONSTRAINT `fk_report_user` FOREIGN KEY (`reporter_id`) REFERENCES `users` (`user_id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_report_waste` FOREIGN KEY (`waste_id`) REFERENCES `waste_points` (`waste_id`) ON DELETE CASCADE ON UPDATE CASCADE;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
