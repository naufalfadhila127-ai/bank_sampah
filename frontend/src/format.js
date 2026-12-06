export const formatNumber = (value, maximumFractionDigits = 0) =>
  new Intl.NumberFormat('id-ID', { maximumFractionDigits }).format(value ?? 0);

export const formatWeight = (value) => `${formatNumber(value, 1)} kg`;

export const formatMonth = (month) => {
  const [year, monthNumber] = month.split('-').map(Number);
  return new Intl.DateTimeFormat('id-ID', { month: 'short' }).format(new Date(year, monthNumber - 1, 1));
};

export const getLastTwelveMonths = () => {
  const now = new Date();
  return Array.from({ length: 12 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - 11 + index, 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  });
};

export const bankTypeLabel = (type) => ({
  induk: 'Bank Sampah Induk',
  unit: 'Bank Sampah Unit',
  tps3r: 'TPS3R',
  komunitas: 'Komunitas',
  lainnya: 'Lainnya'
}[type] || type);

export const statusLabel = (status) => ({
  aktif: 'Aktif',
  tidak_aktif: 'Tidak aktif',
  perlu_verifikasi: 'Perlu verifikasi',
  active: 'Aktif',
  suspended: 'Dinonaktifkan',
  pending: 'Menunggu',
  confirmed: 'Dikonfirmasi',
  rejected: 'Ditolak',
  requested: 'Diajukan',
  approved: 'Disetujui',
  cancelled: 'Dibatalkan',
  scheduled: 'Terjadwal',
  in_progress: 'Dalam proses',
  completed: 'Selesai'
}[status] || status);
