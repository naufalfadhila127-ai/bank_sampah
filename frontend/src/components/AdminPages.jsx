import { useEffect, useState } from 'react';
import { Activity, BarChart3, Building2, Check, CircleAlert, FileText, MapPinned, Plus, ShieldCheck, Trash2, UsersRound } from 'lucide-react';
import { apiRequest } from '../api.js';
import { formatNumber, statusLabel } from '../format.js';

function Intro({ eyebrow, title, description, icon: Icon }) {
  return (
    <div className="module-intro">
      <div className="module-intro-icon"><Icon size={20} /></div>
      <div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2><p>{description}</p></div>
    </div>
  );
}

function Notice({ error, success }) {
  return (
    <>
      {error && <div className="error-banner" role="alert">{error}</div>}
      {success && <div className="success-banner"><Check size={15} /> {success}</div>}
    </>
  );
}

export function AdminOverviewPage({ onNavigate }) {
  const [banks, setBanks] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest('/admin/banks'),
      apiRequest('/admin/accounts'),
      apiRequest('/reports/summary')
    ])
      .then(([nextBanks, nextAccounts, nextReport]) => {
        if (!active) return;
        setBanks(nextBanks);
        setAccounts(nextAccounts);
        setReport(nextReport);
        setError('');
      })
      .catch((loadError) => { if (active) setError(loadError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const pendingBanks = banks.filter((bank) => bank.operationalStatus === 'perlu_verifikasi');
  const activeAccounts = accounts.filter((account) => account.status === 'active');
  const metrics = [
    { label: 'Lokasi terdaftar', value: formatNumber(banks.length), icon: Building2, description: `${formatNumber(banks.filter((bank) => bank.operationalStatus === 'aktif').length)} beroperasi` },
    { label: 'Perlu verifikasi', value: formatNumber(pendingBanks.length), icon: CircleAlert, description: 'Lokasi menunggu pemeriksaan' },
    { label: 'Akun aktif', value: formatNumber(activeAccounts.length), icon: UsersRound, description: 'Nasabah, operator, dan admin' },
    { label: 'Setoran menunggu', value: formatNumber(report?.summary.pendingTransactions || 0), icon: Activity, description: 'Perlu dipantau oleh pengelola' }
  ];

  return (
    <>
      {error && <div className="error-banner" role="alert">{error}</div>}
      <section className="admin-welcome-panel">
        <div>
          <span className="eyebrow">RUANG KENDALI SIBAS</span>
          <h2>Selamat datang, Administrator</h2>
          <p>Kelola akun, lokasi layanan, kategori sampah, dan pantau aktivitas seluruh bank sampah.</p>
        </div>
        <button className="primary-button" onClick={() => onNavigate('accounts')}><UsersRound size={15} /> Kelola akun</button>
      </section>
      <section className="admin-metric-grid" aria-label="Ringkasan administrasi">
        {metrics.map(({ label, value, icon: Icon, description }) => (
          <article className="admin-metric-card panel" key={label}>
            <div className="admin-metric-icon"><Icon size={17} /></div>
            <span>{label}</span>
            <strong>{loading ? '—' : value}</strong>
            <small>{description}</small>
          </article>
        ))}
      </section>
      <section className="admin-overview-grid">
        <article className="panel admin-overview-panel">
          <div className="panel-heading">
            <div><span className="eyebrow">TINDAK LANJUT</span><h2>Lokasi perlu verifikasi</h2><p>Periksa status dan ketepatan lokasi bank sampah maupun TPS3R.</p></div>
            <button className="text-button" onClick={() => onNavigate('banks-admin')}>Buka semua <MapPinned size={14} /></button>
          </div>
          <div className="admin-pending-list">
            {pendingBanks.slice(0, 5).map((bank) => (
              <div className="admin-pending-row" key={`${bank.locationKind}-${bank.id}`}>
                <span className="admin-pending-icon"><MapPinned size={15} /></span>
                <span><strong>{bank.name}</strong><small>{bank.address}</small></span>
                <span className="status-pill status-pill--pending">{statusLabel(bank.operationalStatus)}</span>
              </div>
            ))}
            {!loading && !pendingBanks.length && <div className="module-empty">Tidak ada lokasi yang menunggu verifikasi.</div>}
          </div>
        </article>
        <article className="panel admin-overview-panel">
          <div className="panel-heading">
            <div><span className="eyebrow">AKSES CEPAT</span><h2>Pengelolaan sistem</h2><p>Pilih modul administrasi yang ingin dibuka.</p></div>
          </div>
          <div className="admin-quick-actions">
            <button onClick={() => onNavigate('accounts')}><UsersRound size={16} /><span><strong>Akun dan pengelola</strong><small>Buat operator dan atur penugasan</small></span></button>
            <button onClick={() => onNavigate('categories-admin')}><Activity size={16} /><span><strong>Kategori sampah</strong><small>Atur jenis dan kebijakan penerimaan</small></span></button>
            <button onClick={() => onNavigate('articles-admin')}><FileText size={16} /><span><strong>Konten edukasi</strong><small>Kelola artikel lingkungan</small></span></button>
            <button onClick={() => onNavigate('reports')}><BarChart3 size={16} /><span><strong>Laporan keseluruhan</strong><small>Pantau statistik dan ekspor laporan</small></span></button>
          </div>
        </article>
      </section>
    </>
  );
}

export function AdminAccountsPage({ banks }) {
  const [accounts, setAccounts] = useState([]);
  const [form, setForm] = useState({ fullName: '', email: '', password: '', phoneNumber: '', bankId: '' });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    try { setAccounts(await apiRequest('/admin/accounts')); setError(''); }
    catch (loadError) { setError(loadError.message); }
  }
  useEffect(() => { load(); }, []);

  async function createOperator(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await apiRequest('/admin/operators', {
        method: 'POST',
        body: { ...form, bankId: Number(form.bankId) }
      });
      setSuccess(`Akun pengelola ${form.email} berhasil dibuat.`);
      setForm({ fullName: '', email: '', password: '', phoneNumber: '', bankId: '' });
      await load();
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  async function changeStatus(account, status) {
    try {
      await apiRequest(`/admin/accounts/${account.id}/status`, { method: 'PATCH', body: { status } });
      setSuccess(`Status akun ${account.fullName} diperbarui.`);
      await load();
    } catch (requestError) { setError(requestError.message); }
  }

  async function changeBank(account, bankId) {
    try {
      await apiRequest(`/admin/accounts/${account.id}/bank`, {
        method: 'PATCH',
        body: { bankId: bankId ? Number(bankId) : null }
      });
      setSuccess(`Penugasan bank untuk ${account.fullName} diperbarui.`);
      await load();
    } catch (requestError) { setError(requestError.message); }
  }

  return (
    <section className="module-admin-layout">
      <article className="panel module-panel">
        <Intro eyebrow="PENGELOLA SISTEM" title="Buat akun operator" description="Setiap pengelola ditugaskan ke satu bank sampah." icon={ShieldCheck} />
        <form className="stack-form" onSubmit={createOperator}>
          <label>Nama lengkap<input required minLength="2" maxLength="100" value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} /></label>
          <label>Email<input type="email" required maxLength="190" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>
          <label>Kata sandi awal<input type="password" required minLength="12" maxLength="200" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} /><small>Minimal 12 karakter; sampaikan secara aman kepada pengelola.</small></label>
          <label>Nomor telepon<input maxLength="25" value={form.phoneNumber} onChange={(event) => setForm({ ...form, phoneNumber: event.target.value })} /></label>
          <label>Bank sampah<select required value={form.bankId} onChange={(event) => setForm({ ...form, bankId: event.target.value })}><option value="">Pilih lokasi penugasan</option>{banks.map((bank) => <option key={bank.id} value={bank.id}>{bank.name}</option>)}</select></label>
          <button className="primary-button" disabled={busy || !banks.length}>{busy ? 'Membuat akun…' : 'Buat akun operator'} <Plus size={15} /></button>
        </form>
      </article>
      <article className="panel module-panel">
        <Intro eyebrow="AKSES PENGGUNA" title="Akun terdaftar" description="Kelola status akun dan penugasan operator." icon={UsersRound} />
        <Notice error={error} success={success} />
        <div className="data-table-wrap"><table className="data-table"><thead><tr><th>Nama / email</th><th>Peran</th><th>Bank penugasan</th><th>Status</th><th>Aksi</th></tr></thead><tbody>
          {accounts.map((account) => (
            <tr key={account.id}>
              <td><strong>{account.fullName}</strong><small>{account.email}</small></td>
              <td>{account.role === 'admin' ? 'Administrator' : account.role === 'operator' ? 'Pengelola' : 'Nasabah'}</td>
              <td>{account.role === 'operator' ? <select className="table-select" value={account.bankId || ''} onChange={(event) => changeBank(account, event.target.value)}><option value="">Belum ditugaskan</option>{banks.map((bank) => <option key={bank.id} value={bank.id}>{bank.name}</option>)}</select> : '—'}</td>
              <td><span className={`status-pill status-pill--${account.status}`}>{account.status === 'active' ? 'Aktif' : 'Dinonaktifkan'}</span></td>
              <td>{account.role !== 'admin' && <button className={account.status === 'active' ? 'table-action danger-action' : 'table-action'} onClick={() => changeStatus(account, account.status === 'active' ? 'suspended' : 'active')}>{account.status === 'active' ? 'Nonaktifkan' : 'Aktifkan'}</button>}</td>
            </tr>
          ))}
          {!accounts.length && <tr><td colSpan="5" className="table-empty">Belum ada akun.</td></tr>}
        </tbody></table></div>
      </article>
    </section>
  );
}

const EMPTY_BANK = { name: '', type: 'unit', address: '', district: '', kelurahan: '', contactPhone: '', serviceHours: '', latitude: '', longitude: '' };

export function AdminBanksPage() {
  const [banks, setBanks] = useState([]);
  const [form, setForm] = useState(EMPTY_BANK);
  const [editingBankId, setEditingBankId] = useState(null);
  const [editForm, setEditForm] = useState(EMPTY_BANK);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    try { setBanks(await apiRequest('/admin/banks')); setError(''); }
    catch (loadError) { setError(loadError.message); }
  }
  useEffect(() => { load(); }, []);

  async function createBank(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await apiRequest('/admin/banks', {
        method: 'POST',
        body: { ...form, latitude: Number(form.latitude), longitude: Number(form.longitude) }
      });
      setForm(EMPTY_BANK);
      setSuccess('Lokasi bank berhasil ditambahkan dan menunggu verifikasi.');
      await load();
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  async function updateStatus(bank, status) {
    try {
      await apiRequest(`/admin/banks/${bank.id}`, { method: 'PATCH', body: { status, locationKind: bank.locationKind } });
      setSuccess('Status operasional bank diperbarui.');
      await load();
    } catch (requestError) { setError(requestError.message); }
  }

  function beginEdit(bank) {
    setEditingBankId(bank.id);
    setEditForm({
      name: bank.name,
      type: bank.type,
      address: bank.address || '',
      district: bank.district || '',
      kelurahan: bank.kelurahan || '',
      contactPhone: bank.contactPhone || '',
      serviceHours: bank.serviceHours || '',
      latitude: String(bank.latitude),
      longitude: String(bank.longitude),
      locationKind: bank.locationKind
    });
  }

  async function saveBank(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await apiRequest(`/admin/banks/${editingBankId}`, {
        method: 'PATCH',
        body: { ...editForm, latitude: Number(editForm.latitude), longitude: Number(editForm.longitude) }
      });
      setSuccess('Profil bank sampah dan titik lokasinya diperbarui.');
      setEditingBankId(null);
      await load();
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  return (
    <>
      <section className="panel module-panel">
        <Intro eyebrow="VERIFIKASI LOKASI" title="Bank sampah terdaftar" description="Verifikasi status operasional dan perbarui titik lokasi pada peta." icon={MapPinned} />
        <Notice error={error} success={success} />
        <div className="data-table-wrap"><table className="data-table"><thead><tr><th>Nama bank / alamat</th><th>Jenis & wilayah</th><th>Koordinat</th><th>Status</th><th>Aksi</th></tr></thead><tbody>
          {banks.map((bank) => (
            <tr key={`${bank.locationKind}-${bank.id}`}>
              <td><strong>{bank.name}</strong><small>{bank.address}</small></td>
              <td>{bank.type === 'tps3r' ? 'TPS3R' : bank.type} · {bank.district || 'Wilayah belum diatur'}</td>
              <td>{bank.latitude.toFixed(5)}, {bank.longitude.toFixed(5)}</td>
              <td><select className={`table-select bank-status-select status-select--${bank.operationalStatus}`} value={bank.operationalStatus} onChange={(event) => updateStatus(bank, event.target.value)}><option value="aktif">Aktif</option><option value="tidak_aktif">Tidak aktif</option><option value="perlu_verifikasi">Perlu verifikasi</option></select></td>
              <td><button className="table-action" onClick={() => beginEdit(bank)}>Edit profil</button></td>
            </tr>
          ))}
          {!banks.length && <tr><td colSpan="5" className="table-empty">Belum ada lokasi bank sampah.</td></tr>}
        </tbody></table></div>
        {editingBankId && (
          <form className="bank-form-grid bank-edit-form" onSubmit={saveBank}>
            <div className="bank-form-wide"><Intro eyebrow="PERBARUI LOKASI" title="Edit profil bank sampah" description="Perubahan alamat dan koordinat langsung tercermin pada peta." icon={MapPinned} /></div>
            <label>Nama bank<input required minLength="3" maxLength="150" value={editForm.name} onChange={(event) => setEditForm({ ...editForm, name: event.target.value })} /></label>
            <label>Jenis bank<select disabled={editForm.locationKind === 'site'} value={editForm.type} onChange={(event) => setEditForm({ ...editForm, type: event.target.value })}>{editForm.locationKind === 'site' ? <option value="tps3r">TPS3R</option> : <><option value="induk">Bank Sampah Induk</option><option value="unit">Bank Sampah Unit</option><option value="komunitas">Komunitas</option><option value="lainnya">Lainnya</option></>}</select></label>
            <label className="bank-form-wide">Alamat<input required minLength="5" maxLength="255" value={editForm.address} onChange={(event) => setEditForm({ ...editForm, address: event.target.value })} /></label>
            <label>Kecamatan<input maxLength="80" value={editForm.district} onChange={(event) => setEditForm({ ...editForm, district: event.target.value })} /></label>
            <label>Kelurahan<input maxLength="80" value={editForm.kelurahan} onChange={(event) => setEditForm({ ...editForm, kelurahan: event.target.value })} /></label>
            <label>Telepon<input maxLength="25" value={editForm.contactPhone} onChange={(event) => setEditForm({ ...editForm, contactPhone: event.target.value })} /></label>
            <label>Jam layanan<input maxLength="120" value={editForm.serviceHours} onChange={(event) => setEditForm({ ...editForm, serviceHours: event.target.value })} /></label>
            <label>Latitude<input required type="number" step="any" min="-90" max="90" value={editForm.latitude} onChange={(event) => setEditForm({ ...editForm, latitude: event.target.value })} /></label>
            <label>Longitude<input required type="number" step="any" min="-180" max="180" value={editForm.longitude} onChange={(event) => setEditForm({ ...editForm, longitude: event.target.value })} /></label>
            <div className="row-actions bank-form-wide"><button className="primary-button" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan profil'}</button><button type="button" className="outline-button" onClick={() => setEditingBankId(null)}>Batal</button></div>
          </form>
        )}
      </section>
      <section className="panel module-panel bank-create-panel">
        <Intro eyebrow="TAMBAH LOKASI" title="Daftarkan bank sampah" description="Titik baru dibuat dalam status perlu verifikasi." icon={MapPinned} />
        <form className="bank-form-grid" onSubmit={createBank}>
          <label>Nama bank<input required minLength="3" maxLength="150" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
          <label>Jenis bank<select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })}><option value="induk">Bank Sampah Induk</option><option value="unit">Bank Sampah Unit</option><option value="tps3r">TPS3R</option><option value="komunitas">Komunitas</option><option value="lainnya">Lainnya</option></select></label>
          <label className="bank-form-wide">Alamat<input required minLength="5" maxLength="255" value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} /></label>
          <label>Kecamatan<input maxLength="80" value={form.district} onChange={(event) => setForm({ ...form, district: event.target.value })} /></label>
          <label>Kelurahan<input maxLength="80" value={form.kelurahan} onChange={(event) => setForm({ ...form, kelurahan: event.target.value })} /></label>
          {form.type !== 'tps3r' && <><label>Telepon<input maxLength="25" value={form.contactPhone} onChange={(event) => setForm({ ...form, contactPhone: event.target.value })} /></label>
          <label>Jam layanan<input maxLength="120" value={form.serviceHours} onChange={(event) => setForm({ ...form, serviceHours: event.target.value })} placeholder="08.00–15.00 WIB" /></label></>}
          <label>Latitude<input type="number" step="any" min="-90" max="90" required value={form.latitude} onChange={(event) => setForm({ ...form, latitude: event.target.value })} /></label>
          <label>Longitude<input type="number" step="any" min="-180" max="180" required value={form.longitude} onChange={(event) => setForm({ ...form, longitude: event.target.value })} /></label>
          <button className="primary-button bank-form-wide" disabled={busy}>{busy ? 'Menyimpan…' : 'Tambahkan lokasi'} <Plus size={15} /></button>
        </form>
      </section>
    </>
  );
}

export function AdminCategoriesPage() {
  const [categories, setCategories] = useState([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busyCode, setBusyCode] = useState('');

  async function load() {
    try {
      const rows = await apiRequest('/admin/categories');
      setCategories(rows.map((category) => ({ ...category, draft: { ...category } })));
      setError('');
    } catch (loadError) { setError(loadError.message); }
  }
  useEffect(() => { load(); }, []);

  function edit(code, field, value) {
    setCategories((current) => current.map((category) => category.code === code ? { ...category, draft: { ...category.draft, [field]: value } } : category));
  }

  async function save(category) {
    setBusyCode(category.code);
    setError('');
    setSuccess('');
    try {
      await apiRequest(`/admin/categories/${encodeURIComponent(category.code)}`, { method: 'PUT', body: category.draft });
      setSuccess(`Informasi ${category.draft.name} diperbarui.`);
      await load();
    } catch (requestError) { setError(requestError.message); }
    finally { setBusyCode(''); }
  }

  return (
    <section className="panel module-panel">
      <Intro eyebrow="KAMUS SAMPAH" title="Kelola informasi kategori" description="Kategori bawaan dapat diaktifkan, dinonaktifkan, dan diperbarui kebijakan penerimaannya." icon={RecycleIcon} />
      <Notice error={error} success={success} />
      <div className="admin-category-list">
        {categories.map((category) => (
          <article className="admin-category-row" key={category.code}>
            <div className="admin-category-code"><strong>{category.code}</strong><small>Satuan</small><select value={category.draft.unit} onChange={(event) => edit(category.code, 'unit', event.target.value)}><option value="kg">kg</option><option value="liter">liter</option><option value="pcs">pcs</option></select></div>
            <div className="admin-category-fields">
              <label>Nama tampilan<input maxLength="80" value={category.draft.name} onChange={(event) => edit(category.code, 'name', event.target.value)} /></label>
              <label>Informasi<textarea rows="2" value={category.draft.description || ''} onChange={(event) => edit(category.code, 'description', event.target.value)} /></label>
              <label>Ketentuan penerimaan<textarea rows="2" value={category.draft.acceptanceRules || ''} onChange={(event) => edit(category.code, 'acceptanceRules', event.target.value)} /></label>
              <label className="toggle-setting"><input type="checkbox" checked={category.draft.isActive} onChange={(event) => edit(category.code, 'isActive', event.target.checked)} /><span>Aktif untuk publik</span></label>
            </div>
            <button className="outline-button" disabled={busyCode === category.code} onClick={() => save(category)}>{busyCode === category.code ? 'Menyimpan…' : 'Simpan'}</button>
          </article>
        ))}
        {!categories.length && <div className="module-empty">Kategori belum tersedia.</div>}
      </div>
    </section>
  );
}

function RecycleIcon() {
  return <Trash2 size={20} />;
}

export function AdminArticlesPage() {
  const [articles, setArticles] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ title: '', category: 'Edukasi', summary: '', content: '', isPublished: false });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    try { setArticles(await apiRequest('/admin/articles')); setError(''); }
    catch (loadError) { setError(loadError.message); }
  }
  useEffect(() => { load(); }, []);

  function beginEdit(article) {
    setEditingId(article.id);
    setForm({
      title: article.title,
      category: article.category,
      summary: article.summary,
      content: article.content,
      isPublished: article.isPublished
    });
  }

  function reset() {
    setEditingId(null);
    setForm({ title: '', category: 'Edukasi', summary: '', content: '', isPublished: false });
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const path = editingId ? `/admin/articles/${editingId}` : '/admin/articles';
      await apiRequest(path, { method: editingId ? 'PUT' : 'POST', body: form });
      setSuccess(editingId ? 'Artikel diperbarui.' : 'Artikel ditambahkan.');
      reset();
      await load();
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  async function remove(article) {
    if (!window.confirm(`Hapus artikel “${article.title}”?`)) return;
    try {
      await apiRequest(`/admin/articles/${article.id}`, { method: 'DELETE' });
      setSuccess('Artikel dihapus.');
      await load();
    } catch (requestError) { setError(requestError.message); }
  }

  return (
    <>
      <section className="module-admin-layout">
        <article className="panel module-panel">
          <Intro eyebrow="PUSAT EDUKASI" title={editingId ? 'Edit artikel' : 'Tulis artikel'} description="Konten yang belum dipublikasikan hanya terlihat oleh administrator." icon={ShieldCheck} />
          <form className="stack-form" onSubmit={submit}>
            <label>Judul<input required minLength="4" maxLength="180" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label>
            <label>Kategori<input maxLength="60" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} /></label>
            <label>Ringkasan<textarea required minLength="10" maxLength="500" rows="3" value={form.summary} onChange={(event) => setForm({ ...form, summary: event.target.value })} /></label>
            <label>Konten artikel<textarea required minLength="20" maxLength="50000" rows="8" value={form.content} onChange={(event) => setForm({ ...form, content: event.target.value })} /></label>
            <label className="toggle-setting"><input type="checkbox" checked={form.isPublished} onChange={(event) => setForm({ ...form, isPublished: event.target.checked })} /><span>Publikasikan sekarang</span></label>
            <div className="row-actions"><button className="primary-button" disabled={busy}>{busy ? 'Menyimpan…' : editingId ? 'Simpan perubahan' : 'Simpan artikel'} <Plus size={15} /></button>{editingId && <button type="button" className="outline-button" onClick={reset}>Batal</button>}</div>
          </form>
          <Notice error={error} success={success} />
        </article>
        <article className="panel module-panel">
          <Intro eyebrow="DAFTAR KONTEN" title={`${articles.length} artikel`} description="Pilih artikel untuk mengubah konten atau status publikasi." icon={UsersRound} />
          <div className="admin-article-list">
            {articles.map((article) => <div className="admin-article-row" key={article.id}><div><strong>{article.title}</strong><small>{article.category} · {article.isPublished ? 'Terbit' : 'Draf'}</small></div><div className="row-actions"><button className="table-action" onClick={() => beginEdit(article)}>Edit</button><button className="table-action danger-action" onClick={() => remove(article)}>Hapus</button></div></div>)}
            {!articles.length && <div className="module-empty">Belum ada artikel.</div>}
          </div>
        </article>
      </section>
    </>
  );
}
