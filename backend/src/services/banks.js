import { pool } from '../db.js';
import { haversineKm, isValidCoordinate } from '../geo.js';

const BANKS_QUERY = `
  SELECT
    bank_id AS id,
    bank_name AS name,
    bank_type AS type,
    address,
    district,
    kelurahan,
    contact_phone AS contactPhone,
    service_hours AS serviceHours,
    operational_status AS operationalStatus,
    ST_Longitude(location) AS longitude,
    ST_Latitude(location) AS latitude
  FROM waste_banks
  UNION ALL
  SELECT
    site_id AS id,
    site_name AS name,
    'tps3r' AS type,
    address,
    district,
    kelurahan,
    NULL AS contactPhone,
    NULL AS serviceHours,
    CASE WHEN operational_status = 'Available' THEN 'aktif'
         ELSE operational_status END AS operationalStatus,
    ST_Longitude(location) AS longitude,
    ST_Latitude(location) AS latitude
  FROM collection_sites
  WHERE site_type = 'TPS3R'
`;

export async function listBanks(filters) {
  const [rows] = await pool.query(BANKS_QUERY);
  const hasCoordinates = isValidCoordinate(filters.latitude, filters.longitude);
  const search = filters.search?.trim().toLocaleLowerCase('id-ID');

  let banks = rows.map((bank) => {
    const latitude = Number(bank.latitude);
    const longitude = Number(bank.longitude);
    const distanceKm = hasCoordinates
      ? haversineKm(filters.latitude, filters.longitude, latitude, longitude)
      : null;

    return {
      ...bank,
      latitude,
      longitude,
      distanceKm: distanceKm === null ? null : Number(distanceKm.toFixed(2))
    };
  });

  if (filters.district) {
    banks = banks.filter((bank) => bank.district === filters.district);
  }
  if (filters.type) {
    banks = banks.filter((bank) => bank.type === filters.type);
  }
  if (filters.status) {
    banks = banks.filter((bank) => bank.operationalStatus === filters.status);
  }
  if (search) {
    banks = banks.filter((bank) =>
      `${bank.name} ${bank.address} ${bank.district || ''}`.toLocaleLowerCase('id-ID').includes(search)
    );
  }
  if (hasCoordinates) {
    banks.sort((left, right) => left.distanceKm - right.distanceKm);
  }
  if (filters.radiusKm !== null && hasCoordinates) {
    banks = banks.filter((bank) => bank.distanceKm <= filters.radiusKm);
  }

  return banks;
}
