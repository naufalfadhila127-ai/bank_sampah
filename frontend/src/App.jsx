import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  CircleHelp,
  Compass,
  LocateFixed,
  MapPin,
  Recycle,
  Search,
  UsersRound,
  WalletCards,
  Weight
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import {
  apiRequest,
  getBanks,
  getDashboardSummary,
  getDistrictSummary,
  getMonthlyWaste,
  getRegions
} from './api.js';
import AuthPage from './components/AuthPage.jsx';
import {
  AdminOverviewPage,
  AdminAccountsPage,
  AdminArticlesPage,
  AdminBanksPage,
  AdminCategoriesPage
} from './components/AdminPages.jsx';
import BankList from './components/BankList.jsx';
import BankMap from './components/BankMap.jsx';
import {
  CustomerPickupsPage,
  EducationPage,
  NotificationMenu,
  SchedulePage,
  WalletPage,
  WasteInformationPage
} from './components/MemberPages.jsx';
import {
  CustomersPage,
  DepositsPage,
  OperatorOperationsPage,
  ReportsPage,
  ServicePricingPage
} from './components/OperationsPages.jsx';
import Sidebar, { PageIcon } from './components/Sidebar.jsx';
import StatCard from './components/StatCard.jsx';
import {
  bankTypeLabel,
  formatMonth,
  formatNumber,
  formatWeight,
  getLastTwelveMonths
} from './format.js';

const pageTitles = {
  dashboard: ['Ringkasan aktivitas', 'Pantau perkembangan bank sampah dalam satu tampilan.'],
  map: ['Peta persebaran', 'Temukan lokasi bank sampah dan fasilitas TPS3R di Pangkalpinang.'],
  coverage: ['Analisis jangkauan', 'Lihat perkiraan cakupan layanan berdasarkan radius tiap lokasi.'],
  materials: ['Informasi jenis sampah', 'Pelajari material yang diterima, harga, dan ketentuan penyetoran.'],
  schedules: ['Jadwal pengumpulan', 'Lihat jadwal penyetoran dan layanan penjemputan sampah.'],
  education: ['Edukasi lingkungan', 'Pelajari cara memilah, mengurangi, dan mendaur ulang sampah.'],
  wallet: ['Saldo nasabah', 'Pantau pendapatan, mutasi, dan bukti transaksi setoran.'],
  pickups: ['Penjemputan sampah', 'Ajukan layanan jemput dan pantau status permintaan.'],
  customers: ['Data nasabah', 'Kelola data nasabah pada bank sampah yang ditugaskan.'],
  deposits: ['Transaksi setoran', 'Catat setoran dan konfirmasi nilai untuk saldo nasabah.'],
  services: ['Jenis dan harga', 'Atur jenis material, harga beli, dan ketentuan penerimaan.'],
  operations: ['Jadwal dan layanan', 'Kelola jadwal, penjemputan, penarikan, dan koreksi saldo.'],
  reports: ['Laporan dan statistik', 'Pantau perkembangan pengumpulan dan ekspor laporan.'],
  accounts: ['Akun dan pengelola', 'Buat akun operator, atur penugasan, dan kelola akses.'],
  'banks-admin': ['Verifikasi bank', 'Kelola status operasional dan lokasi bank sampah.'],
  'categories-admin': ['Kelola kategori sampah', 'Perbarui informasi kategori dan kebijakan penerimaan.'],
  'articles-admin': ['Kelola edukasi', 'Tulis, sunting, dan publikasikan artikel lingkungan.']
};

function makeMonthlyChartData(monthly) {
  const values = new Map(monthly.map((item) => [item.month, item.totalKg]));
  return getLastTwelveMonths().map((month) => ({
    month,
    label: formatMonth(month),
    totalKg: values.get(month) || 0
  }));
}

function MetricTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <span>{label}</span>
      <strong>{formatWeight(payload[0].value)}</strong>
    </div>
  );
}

function DashboardPage({ summary, monthly, banks, districts, loadingBanks, onNavigate, apiError }) {
  const chartData = makeMonthlyChartData(monthly);
  const activeLocations = banks.filter((bank) => bank.operationalStatus === 'aktif').length;
  const districtTotal = districts.reduce((sum, item) => sum + item.bankCount, 0);

  return (
    <>
      {apiError && <div className="error-banner" role="alert">{apiError}</div>}
      <section className="stats-grid" aria-label="Ringkasan statistik">
        <StatCard
          icon={Weight}
          label="Sampah terkumpul"
          value={formatNumber(summary.totalWasteKg, 1)}
          suffix=" kg"
          detail="Total setoran terkonfirmasi"
          tone="green"
        />
        <StatCard
          icon={Recycle}
          label="Bank sampah terdaftar"
          value={formatNumber(summary.registeredBanks)}
          detail="Lokasi bank sampah induk, unit & komunitas"
          tone="lime"
        />
        <StatCard
          icon={UsersRound}
          label="Jumlah nasabah"
          value={formatNumber(summary.totalCustomers)}
          detail="Nasabah yang tercatat di sistem"
          tone="blue"
        />
        <StatCard
          icon={WalletCards}
          label="Transaksi penyetoran"
          value={formatNumber(summary.totalTransactions)}
          detail="Setoran yang telah dikonfirmasi"
          tone="orange"
        />
      </section>

      <section className="overview-grid">
        <article className="panel chart-panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">PERFORMA PENGELOLAAN</span>
              <h2>Pengumpulan sampah</h2>
              <p>Berat sampah yang terkumpul setiap bulan</p>
            </div>
            <div className="period-tag"><CalendarDays size={14} /> 12 bulan terakhir <ChevronDown size={14} /></div>
          </div>
          {summary.totalTransactions === 0 ? (
            <div className="chart-empty">
              <div className="chart-empty-icon"><Weight size={20} /></div>
              <strong>Belum ada data setoran</strong>
              <span>Grafik akan terisi setelah transaksi terkonfirmasi tercatat.</span>
            </div>
          ) : (
            <div className="chart-wrap">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 12, right: 12, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="wasteGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#52a76b" stopOpacity={0.22} />
                      <stop offset="100%" stopColor="#52a76b" stopOpacity={0.015} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="#edf0eb" strokeDasharray="3 5" />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#8b938d', fontSize: 11 }} dy={10} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#8b938d', fontSize: 11 }} />
                  <Tooltip content={<MetricTooltip />} />
                  <Area type="monotone" dataKey="totalKg" stroke="#47975e" strokeWidth={2.5} fill="url(#wasteGradient)" activeDot={{ r: 5, strokeWidth: 0, fill: '#347d49' }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="chart-footer">
            <span><i className="legend-dot" /> Total setoran terkonfirmasi</span>
            <button className="text-button" onClick={() => onNavigate('map')}>Lihat lokasi bank <ArrowRight size={14} /></button>
          </div>
        </article>

        <article className="panel district-panel">
          <div className="panel-heading panel-heading--compact">
            <div><span className="eyebrow">PERSEBARAN LOKASI</span><h2>Lokasi per kecamatan</h2></div>
            <button className="icon-button subtle-button" aria-label="Informasi persebaran" title="Jumlah bank sampah dan TPS3R"><CircleHelp size={17} /></button>
          </div>
          {districts.length === 0 ? (
            <div className="district-empty">Data wilayah belum tersedia.</div>
          ) : (
            <div className="district-ranking">
              {districts.slice(0, 5).map((item, index) => {
                const percentage = districtTotal ? Math.max(8, Math.round((item.bankCount / districtTotal) * 100)) : 0;
                return (
                  <div className="district-row" key={item.district}>
                    <div className="district-row-title"><span className="rank-number">0{index + 1}</span><strong>{item.district}</strong><span>{item.bankCount} lokasi</span></div>
                    <div className="district-track"><div style={{ width: `${percentage}%` }} /></div>
                  </div>
                );
              })}
            </div>
          )}
          <div className="district-panel-footer">
            <span><span className="online-dot" /> {formatNumber(banks.length)} lokasi terpetakan</span>
            <button className="text-button" onClick={() => onNavigate('coverage')}>Analisis jangkauan <ArrowRight size={14} /></button>
          </div>
        </article>
      </section>

      <section className="panel overview-map-panel">
        <div className="panel-heading map-overview-heading">
          <div>
            <span className="eyebrow">PETA KOTA PANGKALPINANG</span>
            <h2>Bank sampah di sekitar kita</h2>
            <p><span className="online-dot" /> {formatNumber(activeLocations)} lokasi aktif dari {formatNumber(banks.length)} titik terdata</p>
          </div>
          <button className="outline-button" onClick={() => onNavigate('map')}>Buka peta lengkap <ArrowRight size={15} /></button>
        </div>
        {loadingBanks ? (
          <div className="map-loading"><span className="loader" /> Memuat peta lokasi…</div>
        ) : (
          <BankMap
            banks={banks}
            coverageBanks={banks.filter((bank) => bank.operationalStatus === 'aktif')}
            radiusKm={3}
            className="map-frame--overview"
          />
        )}
        <div className="map-legend">
          <span><i className="legend-marker legend-marker--induk" /> Bank induk</span>
          <span><i className="legend-marker legend-marker--unit" /> Bank unit</span>
          <span><i className="legend-marker legend-marker--tps3r" /> TPS3R</span>
          <button className="text-button" onClick={() => onNavigate('map')}>Lihat daftar lokasi <ArrowRight size={14} /></button>
        </div>
      </section>
    </>
  );
}

function MapPage({
  banks,
  districts,
  filters,
  setFilters,
  loadingBanks,
  userLocation,
  requestLocation,
  locationMessage,
  radiusKm,
  setRadiusKm,
  selectedBank,
  onSelectBank,
  apiError
}) {
  const focusedBank = selectedBank && banks.find((bank) => bank.id === selectedBank.id && bank.type === selectedBank.type);

  return (
    <>
      {apiError && <div className="error-banner" role="alert">{apiError}</div>}
      <section className="map-toolbar panel">
        <label className="search-field">
          <Search size={17} />
          <input
            type="search"
            placeholder="Cari nama, alamat, kecamatan…"
            value={filters.search}
            onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))}
          />
        </label>
        <label className="select-field">
          <span>Wilayah</span>
          <select value={filters.district} onChange={(event) => setFilters((current) => ({ ...current, district: event.target.value }))}>
            <option value="">Semua kecamatan</option>
            {districts.map((district) => <option key={district} value={district}>{district}</option>)}
          </select>
          <ChevronDown size={14} />
        </label>
        <label className="select-field">
          <span>Jenis</span>
          <select value={filters.type} onChange={(event) => setFilters((current) => ({ ...current, type: event.target.value }))}>
            <option value="">Semua jenis</option>
            <option value="induk">Bank Sampah Induk</option>
            <option value="unit">Bank Sampah Unit</option>
            <option value="tps3r">TPS3R</option>
            <option value="komunitas">Komunitas</option>
            <option value="lainnya">Lainnya</option>
          </select>
          <ChevronDown size={14} />
        </label>
        <label className="select-field status-select">
          <span>Status</span>
          <select value={filters.status} onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value }))}>
            <option value="">Semua status</option>
            <option value="aktif">Aktif</option>
            <option value="tidak_aktif">Tidak aktif</option>
            <option value="perlu_verifikasi">Perlu verifikasi</option>
          </select>
          <ChevronDown size={14} />
        </label>
        <button className={`location-button ${userLocation ? 'location-button--active' : ''}`} onClick={requestLocation}>
          {userLocation ? <Check size={16} /> : <LocateFixed size={16} />}
          {userLocation ? 'Lokasi aktif' : 'Cari terdekat'}
        </button>
      </section>
      {locationMessage && <div className={`inline-message ${userLocation ? 'inline-message--success' : 'inline-message--error'}`}>{locationMessage}</div>}
      <section className="map-results-layout">
        <article className="panel full-map-panel">
          <div className="map-panel-heading">
            <div><strong>{userLocation ? 'Lokasi bank terdekat' : 'Persebaran bank sampah'}</strong><span>{banks.length} titik lokasi ditampilkan</span></div>
            <div className="radius-control">
              <span><span className="coverage-dot" /> Radius cakupan</span>
              <select value={radiusKm} onChange={(event) => setRadiusKm(Number(event.target.value))} aria-label="Radius cakupan layanan">
                {[1, 2, 3, 5, 8, 10].map((radius) => <option key={radius} value={radius}>{radius} km</option>)}
              </select>
            </div>
          </div>
          {loadingBanks ? <div className="map-loading"><span className="loader" /> Memuat peta lokasi…</div> : (
            <BankMap
              banks={banks}
              coverageBanks={banks.filter((bank) => bank.operationalStatus === 'aktif')}
              radiusKm={radiusKm}
              userLocation={userLocation}
              focusedBank={focusedBank}
            />
          )}
          <div className="map-legend map-legend--inline">
            <span><i className="legend-marker legend-marker--induk" /> Bank induk</span>
            <span><i className="legend-marker legend-marker--unit" /> Bank unit</span>
            <span><i className="legend-marker legend-marker--tps3r" /> TPS3R</span>
            <span><i className="coverage-dot" /> Radius layanan</span>
          </div>
        </article>
        <aside className="panel locations-panel">
          <div className="locations-panel-heading">
            <div><span className="eyebrow">DIREKTORI LOKASI</span><h2>{userLocation ? 'Terdekat dari Anda' : 'Semua lokasi'}</h2></div>
            <span className="result-count">{banks.length}</span>
          </div>
          <BankList banks={banks} loading={loadingBanks} nearby={Boolean(userLocation)} onSelectBank={onSelectBank} />
          <div className="list-footnote"><MapPin size={14} /> Pilih lokasi untuk melihat detail dan petunjuk arah.</div>
        </aside>
      </section>
    </>
  );
}

function CoveragePage({ banks, districts, loadingBanks, radiusKm, setRadiusKm, apiError, onNavigate }) {
  const activeBanks = banks.filter((bank) => bank.operationalStatus === 'aktif');
  const coveredDistricts = new Set(activeBanks.map((bank) => bank.district).filter(Boolean)).size;
  const byType = useMemo(() => {
    const counts = new Map();
    activeBanks.forEach((bank) => counts.set(bank.type, (counts.get(bank.type) || 0) + 1));
    return [...counts.entries()].sort((left, right) => right[1] - left[1]);
  }, [activeBanks]);

  return (
    <>
      {apiError && <div className="error-banner" role="alert">{apiError}</div>}
      <section className="coverage-summary-grid">
        <article className="coverage-stat panel">
          <div className="stat-icon stat-icon--green"><MapPin size={19} /></div>
          <div><span>Lokasi layanan aktif</span><strong>{formatNumber(activeBanks.length)}</strong></div>
        </article>
        <article className="coverage-stat panel">
          <div className="stat-icon stat-icon--blue"><Compass size={19} /></div>
          <div><span>Kecamatan dengan lokasi aktif</span><strong>{formatNumber(coveredDistricts)}<small> / {formatNumber(districts.length)}</small></strong></div>
        </article>
        <article className="coverage-stat panel">
          <div className="stat-icon stat-icon--lime"><MapPinnedIcon /></div>
          <div><span>Radius analisis</span><strong>{radiusKm}<small> km</small></strong></div>
        </article>
      </section>
      <section className="coverage-layout">
        <article className="panel coverage-map-panel">
          <div className="map-panel-heading">
            <div><span className="eyebrow">AREA PERKIRAAN</span><strong>Lingkaran jangkauan tiap lokasi</strong><span>Estimasi radius, bukan batas wilayah administratif.</span></div>
            <label className="radius-control radius-control--large">
              <span>Ubah radius</span>
              <select value={radiusKm} onChange={(event) => setRadiusKm(Number(event.target.value))} aria-label="Pilih radius jangkauan">
                {[1, 2, 3, 5, 8, 10].map((radius) => <option key={radius} value={radius}>{radius} km</option>)}
              </select>
            </label>
          </div>
          {loadingBanks ? <div className="map-loading"><span className="loader" /> Memuat peta lokasi…</div> : (
            <BankMap banks={activeBanks} radiusKm={radiusKm} />
          )}
          <div className="coverage-map-note"><i className="coverage-dot" /> Area hijau menunjukkan perkiraan radius layanan {radiusKm} km dari setiap bank.</div>
        </article>
        <aside className="panel coverage-insights">
          <div className="panel-heading panel-heading--compact">
            <div><span className="eyebrow">SEBARAN LOKASI AKTIF</span><h2>Per kecamatan</h2></div>
            <span className="result-count">{districts.length}</span>
          </div>
          {districts.length ? (
            <div className="coverage-district-list">
              {districts.map((district) => {
                const count = activeBanks.filter((bank) => bank.district === district).length;
                const share = activeBanks.length ? (count / activeBanks.length) * 100 : 0;
                return (
                  <div className="coverage-district" key={district}>
                    <div><strong>{district}</strong><span>{count} lokasi aktif</span></div>
                    <div className="district-track"><div style={{ width: `${share}%` }} /></div>
                  </div>
                );
              })}
            </div>
          ) : <div className="district-empty">Belum ada data wilayah.</div>}
          <div className="coverage-type-summary">
            <span className="eyebrow">BERDASARKAN JENIS</span>
            {byType.length ? byType.map(([type, count]) => (
              <div key={type}><span>{bankTypeLabel(type)}</span><strong>{count}</strong></div>
            )) : <p>Belum ada lokasi aktif.</p>}
          </div>
          <button className="text-button coverage-map-link" onClick={() => onNavigate('map')}>Jelajahi seluruh lokasi <ArrowRight size={14} /></button>
        </aside>
      </section>
    </>
  );
}

function MapPinnedIcon() {
  return <MapPin size={19} />;
}

export default function App() {
  const [page, setPage] = useState('dashboard');
  const [account, setAccount] = useState(null);
  const [authView, setAuthView] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [summary, setSummary] = useState({ totalWasteKg: 0, registeredBanks: 0, totalCustomers: 0, totalTransactions: 0 });
  const [monthly, setMonthly] = useState([]);
  const [districtSummary, setDistrictSummary] = useState([]);
  const [districts, setDistricts] = useState([]);
  const [banks, setBanks] = useState([]);
  const [filters, setFilters] = useState({ search: '', district: '', type: '', status: '' });
  const [radiusKm, setRadiusKm] = useState(3);
  const [userLocation, setUserLocation] = useState(null);
  const [locationMessage, setLocationMessage] = useState('');
  const [loadingBanks, setLoadingBanks] = useState(true);
  const [dashboardError, setDashboardError] = useState('');
  const [banksError, setBanksError] = useState('');
  const [selectedBank, setSelectedBank] = useState(null);
  const [updatedAt, setUpdatedAt] = useState(null);

  useEffect(() => {
    let active = true;
    apiRequest('/auth/me')
      .then(({ account: currentAccount }) => { if (active) setAccount(currentAccount); })
      .catch((error) => {
        if (active && !error.message.includes('masuk') && !error.message.includes('Sesi')) {
          setAuthError(error.message);
        }
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([getDashboardSummary(), getMonthlyWaste(), getDistrictSummary(), getRegions()])
      .then(([nextSummary, nextMonthly, nextDistrictSummary, nextDistricts]) => {
        if (!active) return;
        setSummary(nextSummary);
        setMonthly(nextMonthly);
        setDistrictSummary(nextDistrictSummary);
        setDistricts(nextDistricts);
        setUpdatedAt(new Date());
      })
      .catch((error) => {
        if (active) setDashboardError(`${error.message} Pastikan API dan MySQL sudah berjalan.`);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    const query = page === 'map' ? { ...filters } : {};
    if (page === 'map' && userLocation) {
      query.lat = userLocation.latitude;
      query.lng = userLocation.longitude;
      query.radiusKm = radiusKm;
      if (!query.status) query.status = 'aktif';
    }

    setLoadingBanks(true);
    getBanks(query)
      .then((nextBanks) => {
        if (active) {
          setBanks(nextBanks);
          setBanksError('');
        }
      })
      .catch((error) => {
        if (active) setBanksError(`${error.message} Pastikan API dan MySQL sudah berjalan.`);
      })
      .finally(() => {
        if (active) setLoadingBanks(false);
      });
    return () => { active = false; };
  }, [filters, page, userLocation, radiusKm]);

  const header = page === 'dashboard' && account?.role === 'admin'
    ? ['Dashboard administrator', 'Pantau verifikasi lokasi, akun, dan aktivitas seluruh bank sampah.']
    : pageTitles[page];
  const today = useMemo(() => new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(new Date()), []);

  const requestLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setLocationMessage('Browser ini tidak mendukung fitur lokasi.');
      return;
    }
    setLocationMessage('Meminta izin lokasi dari browser…');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setUserLocation({ latitude: coords.latitude, longitude: coords.longitude });
        setLocationMessage('Lokasi ditemukan. Daftar diurutkan berdasarkan jarak dan radius pilihan.');
      },
      (error) => {
        const messages = {
          1: 'Izin lokasi ditolak. Aktifkan izin lokasi untuk mencari bank terdekat.',
          2: 'Lokasi tidak dapat ditentukan. Coba lagi di area dengan sinyal lebih baik.',
          3: 'Permintaan lokasi melewati batas waktu. Silakan coba lagi.'
        };
        setLocationMessage(messages[error.code] || 'Lokasi tidak dapat diakses.');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }, []);

  async function login(credentials) {
    setAuthBusy(true);
    setAuthError('');
    try {
      const result = await apiRequest('/auth/login', { method: 'POST', body: credentials });
      setAccount(result.account);
      setAuthView(false);
      setPage('dashboard');
    } catch (error) {
      setAuthError(error.message);
    } finally {
      setAuthBusy(false);
    }
  }

  async function register(details) {
    setAuthBusy(true);
    setAuthError('');
    try {
      const result = await apiRequest('/auth/register', { method: 'POST', body: details });
      setAccount(result.account);
      setAuthView(false);
      setPage('dashboard');
    } catch (error) {
      setAuthError(error.message);
    } finally {
      setAuthBusy(false);
    }
  }

  async function logout() {
    try {
      await apiRequest('/auth/logout', { method: 'POST', body: {} });
      setAccount(null);
      setPage('dashboard');
    } catch (error) {
      setAuthError(error.message);
    }
  }

  const selectBank = useCallback((bank) => {
    setSelectedBank(bank);
    setPage('map');
  }, []);

  const navTitle = header[0];
  const shownBank = selectedBank && banks.some((bank) => bank.id === selectedBank.id && bank.type === selectedBank.type)
    ? selectedBank
    : null;

  if (authView) {
    return <AuthPage onLogin={login} onRegister={register} onBack={() => { setAuthView(false); setAuthError(''); }} error={authError} busy={authBusy} banks={banks} />;
  }

  return (
    <div className="app-shell min-h-screen bg-[#f6f8f5] text-[#1d2921]">
      <Sidebar page={page} onNavigate={setPage} account={account} />
      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb"><span>Ruang kerja</span><span className="breadcrumb-separator">/</span><strong><PageIcon page={page} /> {navTitle}</strong></div>
          <div className="topbar-actions">
            <div className="date-display"><CalendarDays size={15} /><span>{today}</span></div>
            <NotificationMenu account={account} />
            {account ? (
              <>
                <div className="account-chip"><span className="user-avatar">{account.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}</span><span><strong>{account.name}</strong><small>{account.role === 'admin' ? 'Administrator' : account.role === 'operator' ? 'Pengelola' : 'Nasabah'}</small></span></div>
                <button className="topbar-link" onClick={logout}>Keluar</button>
              </>
            ) : <button className="outline-button login-topbar-button" onClick={() => { setAuthError(''); setAuthView(true); }}>Masuk / Daftar</button>}
          </div>
        </header>
        <div className="page-content">
          <div className="page-heading">
            <div>
              <span className="page-kicker"><span className="online-dot" /> SIBAS · PANGKALPINANG</span>
              <h1>{navTitle}<span className="heading-period">.</span></h1>
              <p>{header[1]}</p>
            </div>
            <div className="heading-status"><span className="pulse-dot" /> {updatedAt ? `Diperbarui ${new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(updatedAt)}` : 'Menghubungkan data'}</div>
          </div>

          {page === 'dashboard' && account?.role === 'admin' && <AdminOverviewPage onNavigate={setPage} />}
          {page === 'dashboard' && account?.role !== 'admin' && (
            <DashboardPage
              summary={summary}
              monthly={monthly}
              banks={banks}
              districts={districtSummary}
              loadingBanks={loadingBanks}
              onNavigate={setPage}
              apiError={dashboardError}
            />
          )}
          {page === 'map' && (
            <MapPage
              banks={banks}
              districts={districts}
              filters={filters}
              setFilters={setFilters}
              loadingBanks={loadingBanks}
              userLocation={userLocation}
              requestLocation={requestLocation}
              locationMessage={locationMessage}
              radiusKm={radiusKm}
              setRadiusKm={setRadiusKm}
              selectedBank={selectedBank}
              onSelectBank={selectBank}
              apiError={banksError}
            />
          )}
          {page === 'coverage' && (
            <CoveragePage
              banks={banks}
              districts={districts}
              loadingBanks={loadingBanks}
              radiusKm={radiusKm}
              setRadiusKm={setRadiusKm}
              apiError={banksError}
              onNavigate={setPage}
            />
          )}
          {page === 'materials' && <WasteInformationPage banks={banks} />}
          {page === 'schedules' && <SchedulePage account={account} banks={banks} />}
          {page === 'education' && <EducationPage />}
          {page === 'wallet' && account?.role === 'customer' && <WalletPage />}
          {page === 'pickups' && account?.role === 'customer' && <CustomerPickupsPage banks={banks} />}
          {page === 'customers' && account?.role === 'operator' && <CustomersPage />}
          {page === 'deposits' && account?.role === 'operator' && <DepositsPage account={account} />}
          {page === 'services' && account?.role === 'operator' && <ServicePricingPage />}
          {page === 'operations' && account?.role === 'operator' && <OperatorOperationsPage />}
          {page === 'reports' && account && ['operator', 'admin'].includes(account.role) && <ReportsPage account={account} />}
          {page === 'accounts' && account?.role === 'admin' && <AdminAccountsPage banks={banks.filter((bank) => bank.type !== 'tps3r')} />}
          {page === 'banks-admin' && account?.role === 'admin' && <AdminBanksPage />}
          {page === 'categories-admin' && account?.role === 'admin' && <AdminCategoriesPage />}
          {page === 'articles-admin' && account?.role === 'admin' && <AdminArticlesPage />}
          {shownBank && page === 'map' && <span className="sr-only" aria-live="polite">Lokasi {shownBank.name} dipilih.</span>}
          <footer className="app-footer"><span>© 2026 SIBAS · Sistem Informasi Bank Sampah</span><span><span className="online-dot" /> Data tersinkron otomatis <ArrowDownRight size={13} /></span></footer>
        </div>
      </main>
    </div>
  );
}
