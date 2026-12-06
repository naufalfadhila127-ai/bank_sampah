import { Router } from 'express';
import { listBanks } from './services/banks.js';
import {
  getDashboardSummary,
  getDistricts,
  getDistrictSummary,
  getMonthlyWaste
} from './services/dashboard.js';
import { isValidCoordinate } from './geo.js';
import { pool } from './db.js';

export const router = Router();

function parseBankFilters(query) {
  const latitude = query.lat === undefined ? null : Number(query.lat);
  const longitude = query.lng === undefined ? null : Number(query.lng);
  const hasLatitude = latitude !== null;
  const hasLongitude = longitude !== null;
  if (hasLatitude !== hasLongitude) {
    const error = new Error('Parameter lat dan lng harus digunakan bersama.');
    error.status = 400;
    throw error;
  }
  if (hasLatitude && !isValidCoordinate(latitude, longitude)) {
    const error = new Error('Koordinat latitude/longitude tidak valid.');
    error.status = 400;
    throw error;
  }

  let radiusKm = null;
  if (query.radiusKm !== undefined) {
    radiusKm = Number(query.radiusKm);
    if (!Number.isFinite(radiusKm) || radiusKm <= 0 || radiusKm > 500) {
      const error = new Error('radiusKm harus lebih dari 0 dan maksimal 500.');
      error.status = 400;
      throw error;
    }
    if (!hasLatitude) {
      const error = new Error('Parameter radiusKm memerlukan lat dan lng.');
      error.status = 400;
      throw error;
    }
  }

  const allowedTypes = new Set(['induk', 'unit', 'komunitas', 'lainnya', 'tps3r']);
  const allowedStatuses = new Set(['aktif', 'tidak_aktif', 'perlu_verifikasi']);
  if (query.type && !allowedTypes.has(query.type)) {
    const error = new Error('Jenis bank sampah tidak dikenal.');
    error.status = 400;
    throw error;
  }
  if (query.status && !allowedStatuses.has(query.status)) {
    const error = new Error('Status operasional tidak dikenal.');
    error.status = 400;
    throw error;
  }

  return {
    latitude,
    longitude,
    radiusKm,
    district: typeof query.district === 'string' ? query.district.trim() : '',
    type: query.type || '',
    status: query.status || '',
    search: typeof query.search === 'string' ? query.search : ''
  };
}

const asyncRoute = (handler) => (request, response, next) => {
  Promise.resolve(handler(request, response, next)).catch(next);
};

router.get('/health', asyncRoute(async (_request, response) => {
  response.json({ status: 'ok', database: 'connected' });
}));

router.get('/dashboard/summary', asyncRoute(async (_request, response) => {
  response.json(await getDashboardSummary());
}));

router.get('/dashboard/monthly', asyncRoute(async (_request, response) => {
  response.json(await getMonthlyWaste());
}));

router.get('/dashboard/districts', asyncRoute(async (_request, response) => {
  response.json(await getDistrictSummary());
}));

router.get('/regions', asyncRoute(async (_request, response) => {
  response.json(await getDistricts());
}));

router.get('/banks/:bankId/services', asyncRoute(async (request, response) => {
  const bankId = Number(request.params.bankId);
  if (!Number.isInteger(bankId) || bankId <= 0) {
    const error = new Error('Nomor bank sampah tidak valid.');
    error.status = 400;
    throw error;
  }
  const [rows] = await pool.query(`
    SELECT category.category_code AS code, category.display_name AS name,
      category.description, category.unit,
      COALESCE(service.acceptance_rules, category.acceptance_rules) AS acceptanceRules,
      service.price_per_kg AS pricePerKg
    FROM bank_services service
    JOIN waste_categories category ON category.category_code = service.category_code
    WHERE service.bank_id = ? AND service.is_active = 1 AND category.is_active = 1
    ORDER BY category.display_name
  `, [bankId]);
  response.json(rows.map((row) => ({ ...row, pricePerKg: Number(row.pricePerKg) })));
}));

router.get('/banks/nearby', asyncRoute(async (request, response) => {
  const filters = parseBankFilters(request.query);
  if (filters.latitude === null) {
    const error = new Error('Lokasi pengguna (lat dan lng) wajib disertakan.');
    error.status = 400;
    throw error;
  }
  response.json(await listBanks(filters));
}));

router.get('/banks', asyncRoute(async (request, response) => {
  response.json(await listBanks(parseBankFilters(request.query)));
}));
