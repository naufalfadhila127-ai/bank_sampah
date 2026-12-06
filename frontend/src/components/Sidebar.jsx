import { BarChart3, BookOpen, CalendarDays, ChevronDown, Compass, LayoutDashboard, Leaf, MapPinned, Recycle, UsersRound, Wallet } from 'lucide-react';

const publicNavigation = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'map', label: 'Peta persebaran', icon: MapPinned },
  { id: 'coverage', label: 'Jangkauan layanan', icon: Compass },
  { id: 'materials', label: 'Jenis sampah', icon: Recycle },
  { id: 'schedules', label: 'Jadwal layanan', icon: CalendarDays },
  { id: 'education', label: 'Edukasi lingkungan', icon: BookOpen }
];

const roleNavigation = {
  customer: [{ id: 'wallet', label: 'Saldo & transaksi', icon: Wallet }, { id: 'pickups', label: 'Penjemputan', icon: CalendarDays }],
  operator: [
    { id: 'customers', label: 'Data nasabah', icon: UsersRound },
    { id: 'deposits', label: 'Transaksi setoran', icon: Recycle },
    { id: 'services', label: 'Jenis & harga', icon: Wallet },
    { id: 'operations', label: 'Jadwal & layanan', icon: CalendarDays },
    { id: 'reports', label: 'Laporan', icon: BarChart3 }
  ],
  admin: [
    { id: 'accounts', label: 'Akun & pengelola', icon: UsersRound },
    { id: 'banks-admin', label: 'Verifikasi bank', icon: MapPinned },
    { id: 'categories-admin', label: 'Kelola kategori', icon: Recycle },
    { id: 'articles-admin', label: 'Kelola edukasi', icon: BookOpen },
    { id: 'reports', label: 'Laporan keseluruhan', icon: BarChart3 }
  ]
};

export default function Sidebar({ page, onNavigate, account }) {
  const navigation = [...publicNavigation, ...(account ? roleNavigation[account.role] || [] : [])];

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark"><Leaf size={22} strokeWidth={2.5} /></div>
        <div><strong>SIBAS</strong><span>Bank Sampah</span></div>
      </div>
      <div className="workspace-switcher">
        <span className="workspace-avatar">P</span>
        <span><strong>Pangkalpinang</strong><small>Area operasional</small></span>
        <ChevronDown size={16} />
      </div>
      <div className="nav-caption">MENU UTAMA</div>
      <nav className="side-nav" aria-label="Navigasi utama">
        {navigation.map(({ id, label, icon: Icon }) => (
          <button key={id} aria-label={label} title={label} className={`nav-item ${page === id ? 'nav-item--active' : ''}`} onClick={() => onNavigate(id)}>
            <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
          </button>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <div className="impact-card">
          <div className="impact-icon"><Leaf size={16} /></div>
          <strong>Langkah kecil,<br />dampak besar.</strong>
          <span>Pantau gerakan hijau di sekitar kita.</span>
          <div className="impact-sparkle">✳</div>
        </div>
        <div className="sidebar-footnote"><span className="online-dot" /> {account ? `${account.role} · akun aktif` : 'Jelajahi SIBAS sebagai tamu'}</div>
      </div>
    </aside>
  );
}

export function PageIcon({ page }) {
  const icons = {
    map: MapPinned,
    coverage: Compass,
    materials: Recycle,
    schedules: CalendarDays,
    education: BookOpen,
    wallet: Wallet,
    pickups: CalendarDays,
    customers: UsersRound,
    deposits: Recycle,
    services: Wallet,
    operations: CalendarDays,
    reports: BarChart3,
    accounts: UsersRound,
    'banks-admin': MapPinned,
    'categories-admin': Recycle,
    'articles-admin': BookOpen
  };
  const Icon = icons[page] || LayoutDashboard;
  return <Icon size={15} />;
}
