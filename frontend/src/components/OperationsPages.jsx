import { useEffect, useMemo, useState } from 'react';
import { ArrowDownToLine, ArrowRight, Check, Clock3, Download, Plus, Search, Settings2, Truck, UsersRound, Wallet } from 'lucide-react';
import { API_URL, apiRequest } from '../api.js';
import { formatNumber, formatWeight, statusLabel } from '../format.js';

const money = (value) => new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0
}).format(value || 0);

const dateTime = (value) => new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'medium',
  timeStyle: 'short'
}).format(new Date(value));

function Intro({ eyebrow, title, description, icon: Icon }) {
  return (
    <div className="module-intro">
      <div className="module-intro-icon"><Icon size={20} /></div>
      <div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2><p>{description}</p></div>
    </div>
  );
}

function ErrorNotice({ error, success }) {
  return (
    <>
      {error && <div className="error-banner" role="alert">{error}</div>}
      {success && <div className="success-banner"><Check size={15} /> {success}</div>}
    </>
  );
}

export function DepositsPage({ account }) {
  const [customers, setCustomers] = useState([]);
  const [services, setServices] = useState([]);
  const [deposits, setDeposits] = useState([]);
  const [customerId, setCustomerId] = useState('');
  const [categoryCode, setCategoryCode] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [filter, setFilter] = useState('pending');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const query = new URLSearchParams();
      if (filter) query.set('status', filter);
      if (search.trim()) query.set('search', search.trim());
      const [nextCustomers, nextServices, nextDeposits] = await Promise.all([
        apiRequest('/operator/customers'),
        apiRequest('/operator/services'),
        apiRequest(`/operator/deposits${query.size ? `?${query}` : ''}`)
      ]);
      setCustomers(nextCustomers);
      setServices(nextServices.filter((service) => service.serviceActive && service.categoryActive && service.pricePerKg > 0));
      setDeposits(nextDeposits);
      if (!customerId && nextCustomers.length) setCustomerId(String(nextCustomers[0].id));
      if (!categoryCode && nextServices.length) setCategoryCode(nextServices[0].code);
      setError('');
    } catch (loadError) {
      setError(loadError.message);
    }
  }

  useEffect(() => { load(); }, [filter]);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const result = await apiRequest('/operator/deposits', {
        method: 'POST',
        body: { customerId: Number(customerId), categoryCode, weightKg: Number(weightKg) }
      });
      setSuccess(`Setoran ${result.receiptCode} dicatat dan menunggu konfirmasi.`);
      setWeightKg('');
      setFilter('pending');
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function process(id, status) {
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/operator/deposits/${id}/status`, { method: 'PATCH', body: { status } });
      setSuccess(status === 'confirmed' ? 'Setoran dikonfirmasi dan saldo nasabah diperbarui.' : 'Setoran ditolak.');
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  const selectedService = services.find((service) => service.code === categoryCode);
  const estimatedValue = selectedService && Number(weightKg) > 0
    ? Number(weightKg) * selectedService.pricePerKg
    : 0;

  return (
    <>
      <ErrorNotice error={error} success={success} />
      <section className="operator-grid">
        <article className="panel module-panel">
          <Intro eyebrow="PENYETORAN BARU" title="Catat setoran sampah" description={`Nasabah tersimpan di bank ${account.bankId ? `#${account.bankId}` : 'yang ditugaskan'}.`} icon={ArrowDownToLine} />
          <form className="stack-form" onSubmit={submit}>
            <label>Nasabah<select required value={customerId} onChange={(event) => setCustomerId(event.target.value)}><option value="">Pilih nasabah</option>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.fullName} · {customer.customerNumber}</option>)}</select></label>
            <label>Jenis sampah<select required value={categoryCode} onChange={(event) => setCategoryCode(event.target.value)}><option value="">Pilih jenis</option>{services.map((service) => <option key={service.code} value={service.code}>{service.name} · {money(service.pricePerKg)}/{service.unit}</option>)}</select></label>
            <label>Berat sampah (kg)<input type="number" min="0.01" step="0.01" max="1000000" required value={weightKg} onChange={(event) => setWeightKg(event.target.value)} /></label>
            <div className="deposit-price-preview"><span>Harga per kg<strong>{selectedService ? money(selectedService.pricePerKg) : '—'}</strong></span><span>Estimasi nilai<strong>{money(estimatedValue)}</strong></span></div>
            <button className="primary-button" disabled={busy || !customers.length || !services.length}>{busy ? 'Menyimpan…' : 'Simpan setoran'}</button>
            {!customers.length && <small className="muted-note">Tambahkan nasabah terlebih dahulu pada menu Data nasabah.</small>}
            {!services.length && <small className="muted-note">Belum ada kategori dengan harga aktif. Atur harga pada menu Jenis & harga.</small>}
          </form>
        </article>
        <article className="panel module-panel">
          <div className="list-toolbar">
            <Intro eyebrow="BUKU TRANSAKSI" title="Setoran masuk" description="Saldo hanya bertambah setelah setoran dikonfirmasi." icon={Clock3} />
            <label className="compact-select"><span>Status</span><select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="">Semua</option><option value="pending">Menunggu</option><option value="confirmed">Dikonfirmasi</option><option value="rejected">Ditolak</option></select></label>
          </div>
          <label className="table-search"><Search size={15} /><input placeholder="Cari nasabah atau kode bukti" value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') load(); }} /><button onClick={load}>Cari</button></label>
          <div className="data-table-wrap"><table className="data-table"><thead><tr><th>Bukti / tanggal</th><th>Nasabah</th><th>Jenis & berat</th><th>Nilai</th><th>Status / aksi</th></tr></thead><tbody>
            {deposits.map((deposit) => (
              <tr key={deposit.id}>
                <td><strong>{deposit.receiptCode}</strong><small>{dateTime(deposit.transactionDate)}</small></td>
                <td>{deposit.customerName}</td>
                <td>{deposit.categoryName}<small>{formatWeight(deposit.weightKg)} · {money(deposit.pricePerKg)}/kg</small></td>
                <td>{money(deposit.totalValue)}</td>
                <td><span className={`status-pill status-pill--${deposit.status}`}>{statusLabel(deposit.status)}</span>{deposit.status === 'pending' && <div className="row-actions"><button className="table-action" disabled={busy} onClick={() => process(deposit.id, 'confirmed')}>Konfirmasi</button><button className="table-action danger-action" disabled={busy} onClick={() => process(deposit.id, 'rejected')}>Tolak</button></div>}</td>
              </tr>
            ))}
            {!deposits.length && <tr><td colSpan="5" className="table-empty">Belum ada transaksi pada filter ini.</td></tr>}
          </tbody></table></div>
        </article>
      </section>
    </>
  );
}

export function CustomersPage() {
  const [customers, setCustomers] = useState([]);
  const [form, setForm] = useState({ fullName: '', phoneNumber: '', district: '', kelurahan: '' });
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const query = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      setCustomers(await apiRequest(`/operator/customers${query}`));
      setError('');
    } catch (loadError) { setError(loadError.message); }
  }
  useEffect(() => { load(); }, []);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const customer = await apiRequest('/operator/customers', { method: 'POST', body: form });
      setSuccess(`Nasabah ${customer.customerNumber} berhasil ditambahkan.`);
      setForm({ fullName: '', phoneNumber: '', district: '', kelurahan: '' });
      await load();
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  async function updatePhone(customer) {
    const phoneNumber = window.prompt(`Nomor telepon untuk ${customer.fullName}:`, customer.phoneNumber || '');
    if (phoneNumber === null) return;
    try {
      await apiRequest(`/operator/customers/${customer.id}`, { method: 'PATCH', body: { phoneNumber } });
      setSuccess('Data nasabah diperbarui.');
      await load();
    } catch (requestError) { setError(requestError.message); }
  }

  return (
    <>
      <ErrorNotice error={error} success={success} />
      <section className="operator-grid">
        <article className="panel module-panel">
          <Intro eyebrow="REGISTRASI NASABAH" title="Tambah nasabah" description="Nasabah yang ditambahkan operator dapat dipilih saat mencatat setoran." icon={UsersRound} />
          <form className="stack-form" onSubmit={submit}>
            <label>Nama lengkap<input required minLength="2" maxLength="100" value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} /></label>
            <label>Nomor telepon<input maxLength="25" value={form.phoneNumber} onChange={(event) => setForm({ ...form, phoneNumber: event.target.value })} /></label>
            <div className="auth-row"><label>Kecamatan<input maxLength="80" value={form.district} onChange={(event) => setForm({ ...form, district: event.target.value })} /></label><label>Kelurahan<input maxLength="80" value={form.kelurahan} onChange={(event) => setForm({ ...form, kelurahan: event.target.value })} /></label></div>
            <button className="primary-button" disabled={busy}>{busy ? 'Menyimpan…' : 'Tambah nasabah'} <Plus size={15} /></button>
          </form>
        </article>
        <article className="panel module-panel">
          <div className="list-toolbar"><Intro eyebrow="DATABASE NASABAH" title={`${formatNumber(customers.length)} nasabah`} description="Nasabah yang terhubung dengan bank sampah Anda." icon={UsersRound} /><label className="table-search table-search--compact"><Search size={15} /><input placeholder="Cari nama / nomor nasabah" value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') load(); }} /><button onClick={load}>Cari</button></label></div>
          <div className="data-table-wrap"><table className="data-table"><thead><tr><th>Nasabah</th><th>Nomor</th><th>Wilayah</th><th>Saldo</th><th>Telepon</th></tr></thead><tbody>
            {customers.map((customer) => <tr key={customer.id}><td><strong>{customer.fullName}</strong></td><td>{customer.customerNumber}</td><td>{customer.district || '—'}{customer.kelurahan ? ` · ${customer.kelurahan}` : ''}</td><td>{money(customer.balance)}</td><td><button className="table-action" onClick={() => updatePhone(customer)}>{customer.phoneNumber || 'Tambah telepon'}</button></td></tr>)}
            {!customers.length && <tr><td colSpan="5" className="table-empty">Nasabah belum tercatat untuk bank ini.</td></tr>}
          </tbody></table></div>
        </article>
      </section>
    </>
  );
}

export function ServicePricingPage() {
  const [services, setServices] = useState([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busyCode, setBusyCode] = useState('');

  async function load() {
    try {
      const rows = await apiRequest('/operator/services');
      setServices(rows.map((service) => ({ ...service, draftPrice: service.pricePerKg ?? 0, draftRules: service.acceptanceRules || '' })));
      setError('');
    } catch (loadError) { setError(loadError.message); }
  }
  useEffect(() => { load(); }, []);

  function update(code, changes) {
    setServices((current) => current.map((service) => service.code === code ? { ...service, ...changes } : service));
  }

  async function save(service) {
    setBusyCode(service.code);
    setError('');
    setSuccess('');
    try {
      await apiRequest(`/operator/services/${encodeURIComponent(service.code)}`, {
        method: 'PUT',
        body: { pricePerKg: Number(service.draftPrice), acceptanceRules: service.draftRules, isActive: service.draftActive ?? service.serviceActive }
      });
      setSuccess(`Harga dan ketentuan ${service.name} diperbarui.`);
      await load();
    } catch (requestError) { setError(requestError.message); }
    finally { setBusyCode(''); }
  }

  return (
    <section className="panel module-panel">
      <Intro eyebrow="KEBIJAKAN PENERIMAAN" title="Jenis sampah & harga beli" description="Atur harga yang dipakai sebagai snapshot saat transaksi setoran dicatat." icon={Settings2} />
      <ErrorNotice error={error} success={success} />
      <div className="service-settings-list">
        {services.map((service) => (
          <article className="service-setting" key={service.code}>
            <div className="service-setting-info"><span className={`category-symbol category-symbol--${service.code}`}><ArrowDownToLine size={17} /></span><div><strong>{service.name}</strong><small>{service.code} · satuan {service.defaultUnit}</small></div></div>
            <label>Harga per kg<input type="number" min="0" step="1" value={service.draftPrice} onChange={(event) => update(service.code, { draftPrice: event.target.value })} /></label>
            <label>Ketentuan penerimaan<input maxLength="2000" value={service.draftRules} onChange={(event) => update(service.code, { draftRules: event.target.value })} placeholder="Bersih, kering, dan terpilah…" /></label>
            <label className="toggle-setting"><input type="checkbox" checked={service.draftActive ?? service.serviceActive} disabled={!service.categoryActive} onChange={(event) => update(service.code, { draftActive: event.target.checked })} /><span>{service.categoryActive ? 'Diterima' : 'Kategori dinonaktifkan'}</span></label>
            <button className="outline-button" disabled={busyCode === service.code || !service.categoryActive} onClick={() => save(service)}>{busyCode === service.code ? 'Menyimpan…' : 'Simpan harga'}</button>
          </article>
        ))}
        {!services.length && <div className="module-empty">Kategori belum tersedia.</div>}
      </div>
    </section>
  );
}

export function OperatorOperationsPage() {
  const [tab, setTab] = useState('schedules');
  const [schedules, setSchedules] = useState([]);
  const [pickups, setPickups] = useState([]);
  const [withdrawals, setWithdrawals] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({ type: 'deposit', title: '', location: '', startAt: '', endAt: '', notes: '' });
  const [adjustment, setAdjustment] = useState({ customerId: '', direction: 'credit', amount: '', memo: '' });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const [nextSchedules, nextPickups, nextWithdrawals, nextCustomers, nextProfile] = await Promise.all([
        apiRequest('/operator/schedules'),
        apiRequest('/operator/pickups'),
        apiRequest('/operator/withdrawals'),
        apiRequest('/operator/customers'),
        apiRequest('/operator/bank-profile')
      ]);
      setSchedules(nextSchedules);
      setPickups(nextPickups);
      setWithdrawals(nextWithdrawals);
      setCustomers(nextCustomers);
      setProfile({
        ...nextProfile,
        latitude: String(nextProfile.latitude),
        longitude: String(nextProfile.longitude)
      });
      setError('');
    } catch (loadError) { setError(loadError.message); }
  }
  useEffect(() => { load(); }, []);

  async function createSchedule(event) {
    event.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/operator/schedules', { method: 'POST', body: form });
      setSuccess('Jadwal layanan berhasil diterbitkan.');
      setForm({ type: 'deposit', title: '', location: '', startAt: '', endAt: '', notes: '' });
      await load();
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  async function updatePickup(id, status) {
    try {
      await apiRequest(`/operator/pickups/${id}/status`, { method: 'PATCH', body: { status } });
      setSuccess('Status penjemputan diperbarui dan nasabah diberi notifikasi.');
      await load();
    } catch (requestError) { setError(requestError.message); }
  }

  async function updateWithdrawal(id, status) {
    setBusy(true);
    try {
      await apiRequest(`/operator/withdrawals/${id}/status`, { method: 'PATCH', body: { status } });
      setSuccess(status === 'approved' ? 'Penarikan disetujui dan saldo berkurang.' : 'Penarikan ditolak; saldo nasabah tidak berubah.');
      await load();
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  async function submitAdjustment(event) {
    event.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/operator/wallet-adjustments', { method: 'POST', body: { ...adjustment, customerId: Number(adjustment.customerId), amount: Number(adjustment.amount) } });
      setSuccess('Penyesuaian saldo dicatat pada buku mutasi.');
      setAdjustment({ customerId: '', direction: 'credit', amount: '', memo: '' });
      await load();
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  async function saveProfile(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await apiRequest('/operator/bank-profile', {
        method: 'PUT',
        body: { ...profile, latitude: Number(profile.latitude), longitude: Number(profile.longitude) }
      });
      setSuccess('Profil dan titik lokasi bank sampah diperbarui.');
      await load();
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  const tabs = [
    ['profile', 'Profil bank'],
    ['schedules', 'Jadwal layanan'],
    ['pickups', `Penjemputan${pickups.filter((pickup) => pickup.status === 'requested').length ? ` · ${pickups.filter((pickup) => pickup.status === 'requested').length}` : ''}`],
    ['withdrawals', 'Penarikan saldo'],
    ['adjustment', 'Koreksi saldo']
  ];

  return (
    <section className="panel module-panel">
      <Intro eyebrow="OPERASIONAL BANK" title="Jadwal, penjemputan & saldo" description="Kelola permintaan layanan masyarakat di bank sampah Anda." icon={Truck} />
      <ErrorNotice error={error} success={success} />
      <div className="module-tabs">{tabs.map(([id, label]) => <button key={id} className={tab === id ? 'module-tab module-tab--active' : 'module-tab'} onClick={() => setTab(id)}>{label}</button>)}</div>
      {tab === 'profile' && (
        <form className="bank-form-grid operator-profile-form" onSubmit={saveProfile}>
          <label>Nama bank<input required minLength="3" maxLength="150" value={profile?.name || ''} onChange={(event) => setProfile({ ...profile, name: event.target.value })} /></label>
          <label>Alamat<input required minLength="5" maxLength="255" value={profile?.address || ''} onChange={(event) => setProfile({ ...profile, address: event.target.value })} /></label>
          <label>Kecamatan<input maxLength="80" value={profile?.district || ''} onChange={(event) => setProfile({ ...profile, district: event.target.value })} /></label>
          <label>Kelurahan<input maxLength="80" value={profile?.kelurahan || ''} onChange={(event) => setProfile({ ...profile, kelurahan: event.target.value })} /></label>
          <label>Telepon<input maxLength="25" value={profile?.contactPhone || ''} onChange={(event) => setProfile({ ...profile, contactPhone: event.target.value })} /></label>
          <label>Jam layanan<input maxLength="120" value={profile?.serviceHours || ''} onChange={(event) => setProfile({ ...profile, serviceHours: event.target.value })} /></label>
          <label>Latitude<input required type="number" step="any" min="-90" max="90" value={profile?.latitude || ''} onChange={(event) => setProfile({ ...profile, latitude: event.target.value })} /></label>
          <label>Longitude<input required type="number" step="any" min="-180" max="180" value={profile?.longitude || ''} onChange={(event) => setProfile({ ...profile, longitude: event.target.value })} /></label>
          <button className="primary-button bank-form-wide" disabled={busy || !profile}>{busy ? 'Menyimpan…' : 'Simpan profil bank'}</button>
        </form>
      )}
      {tab === 'schedules' && (
        <div className="operator-grid operator-grid--compact">
          <form className="stack-form schedule-form" onSubmit={createSchedule}>
            <h3>Terbitkan jadwal</h3>
            <label>Jenis layanan<select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })}><option value="deposit">Penyetoran</option><option value="pickup">Penjemputan</option></select></label>
            <label>Judul<input required minLength="3" maxLength="120" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label>
            <label>Lokasi<input required minLength="3" maxLength="255" value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} /></label>
            <label>Mulai<input type="datetime-local" required value={form.startAt} onChange={(event) => setForm({ ...form, startAt: event.target.value })} /></label>
            <label>Selesai (opsional)<input type="datetime-local" value={form.endAt} onChange={(event) => setForm({ ...form, endAt: event.target.value })} /></label>
            <label>Catatan<textarea rows="2" maxLength="500" value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} /></label>
            <button className="primary-button" disabled={busy}>{busy ? 'Menyimpan…' : 'Terbitkan jadwal'}</button>
          </form>
          <div className="schedule-list schedule-list--operator">
            {schedules.map((schedule) => (
              <article className="schedule-card" key={schedule.id}>
                <div className={`schedule-type-icon schedule-type-icon--${schedule.type}`}><Clock3 size={17} /></div>
                <div className="schedule-main"><span className="schedule-kind">{schedule.type === 'pickup' ? 'PENJEMPUTAN' : 'PENYETORAN'} · {statusLabel(schedule.status)}</span><h3>{schedule.title}</h3><div className="schedule-detail">{dateTime(schedule.startAt)} · {schedule.location}</div></div>
                {schedule.status === 'scheduled' && <button className="table-action danger-action" onClick={async () => { await apiRequest(`/operator/schedules/${schedule.id}`, { method: 'PATCH', body: { status: 'cancelled' } }); await load(); }}>Batalkan</button>}
              </article>
            ))}
            {!schedules.length && <div className="module-empty">Belum ada jadwal yang diterbitkan.</div>}
          </div>
        </div>
      )}
      {tab === 'pickups' && (
        <div className="operations-list">
          {pickups.map((pickup) => {
            const actions = pickup.status === 'requested' ? [['scheduled', 'Jadwalkan'], ['rejected', 'Tolak']]
              : pickup.status === 'scheduled' ? [['in_progress', 'Mulai jemput'], ['rejected', 'Tolak']]
                : pickup.status === 'in_progress' ? [['completed', 'Tandai selesai']] : [];
            return <article className="operation-row" key={pickup.id}><div><strong>{pickup.customerName}</strong><span>{pickup.address}</span><small>{dateTime(pickup.requestedFor)} · {pickup.phoneNumber || 'Tanpa nomor telepon'}</small></div><span className={`status-pill status-pill--${pickup.status}`}>{statusLabel(pickup.status)}</span><div className="row-actions">{actions.map(([status, label]) => <button key={status} className={status === 'rejected' ? 'table-action danger-action' : 'table-action'} onClick={() => updatePickup(pickup.id, status)}>{label}</button>)}</div></article>;
          })}
          {!pickups.length && <div className="module-empty">Belum ada permintaan penjemputan.</div>}
        </div>
      )}
      {tab === 'withdrawals' && (
        <div className="operations-list">
          {withdrawals.map((withdrawal) => <article className="operation-row" key={withdrawal.id}><div><strong>{withdrawal.customerName}</strong><span>{withdrawal.bankName} · {money(withdrawal.amount)}</span><small>Diajukan {dateTime(withdrawal.requestedAt)}</small></div><span className={`status-pill status-pill--${withdrawal.status}`}>{statusLabel(withdrawal.status)}</span>{withdrawal.status === 'requested' && <div className="row-actions"><button className="table-action" disabled={busy} onClick={() => updateWithdrawal(withdrawal.id, 'approved')}>Setujui</button><button className="table-action danger-action" disabled={busy} onClick={() => updateWithdrawal(withdrawal.id, 'rejected')}>Tolak</button></div>}</article>)}
          {!withdrawals.length && <div className="module-empty">Belum ada permintaan penarikan.</div>}
        </div>
      )}
      {tab === 'adjustment' && (
        <form className="stack-form adjustment-form" onSubmit={submitAdjustment}>
          <p>Setiap koreksi tercatat permanen di mutasi saldo nasabah.</p>
          <label>Nasabah<select required value={adjustment.customerId} onChange={(event) => setAdjustment({ ...adjustment, customerId: event.target.value })}><option value="">Pilih nasabah</option>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.fullName} · {customer.customerNumber}</option>)}</select></label>
          <label>Jenis koreksi<select value={adjustment.direction} onChange={(event) => setAdjustment({ ...adjustment, direction: event.target.value })}><option value="credit">Kredit saldo</option><option value="debit">Debit saldo</option></select></label>
          <label>Jumlah (Rp)<input type="number" required min="1" step="1" value={adjustment.amount} onChange={(event) => setAdjustment({ ...adjustment, amount: event.target.value })} /></label>
          <label>Alasan wajib<input required minLength="4" maxLength="255" value={adjustment.memo} onChange={(event) => setAdjustment({ ...adjustment, memo: event.target.value })} /></label>
          <button className="primary-button" disabled={busy}>{busy ? 'Menyimpan…' : 'Catat penyesuaian'}</button>
        </form>
      )}
    </section>
  );
}

export function ReportsPage({ account }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function load(event) {
    event?.preventDefault();
    setLoading(true);
    setError('');
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    try {
      setReport(await apiRequest(`/reports/summary${params.size ? `?${params}` : ''}`));
    } catch (loadError) { setError(loadError.message); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  const exportUrl = (format) => {
    const params = new URLSearchParams({ format });
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    return `${API_URL}/reports/export?${params}`;
  };
  const maxWeight = Math.max(1, ...((report?.byCategory || []).map((row) => Number(row.weightKg))));

  return (
    <section className="panel module-panel">
      <div className="module-panel-heading">
        <Intro eyebrow={account.role === 'admin' ? 'ANALISIS SISTEM' : 'ANALISIS BANK'} title="Laporan pengelolaan sampah" description="Statistik transaksi, berat, nilai, kategori, bulan, dan lokasi." icon={Download} />
        <div className="report-actions"><a className="outline-button" href={exportUrl('pdf')}><Download size={14} /> Ekspor PDF</a><a className="primary-button" href={exportUrl('xlsx')}><Download size={14} /> Ekspor Excel</a></div>
      </div>
      <ErrorNotice error={error} />
      <form className="report-filter" onSubmit={load}>
        <label>Dari tanggal<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
        <label>Sampai tanggal<input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label>
        <button className="outline-button" disabled={loading}>{loading ? 'Memuat…' : 'Terapkan periode'} <ArrowRight size={14} /></button>
      </form>
      {report && (
        <>
          <div className="report-summary-grid">
            <article><span>Total berat terkonfirmasi</span><strong>{formatWeight(report.summary.totalWeightKg)}</strong></article>
            <article><span>Nilai setoran</span><strong>{money(report.summary.totalValue)}</strong></article>
            <article><span>Jumlah transaksi</span><strong>{formatNumber(report.summary.totalTransactions)}</strong><small>{formatNumber(report.summary.confirmedTransactions)} dikonfirmasi · {formatNumber(report.summary.pendingTransactions)} menunggu</small></article>
          </div>
          <div className="report-charts-grid">
            <article className="report-chart"><h3>Total berdasarkan jenis</h3>{report.byCategory.map((row) => <div className="report-bar-row" key={row.categoryCode}><span>{row.category || row.categoryCode}</span><div className="district-track"><div style={{ width: `${Math.max(3, (Number(row.weightKg) / maxWeight) * 100)}%` }} /></div><strong>{formatWeight(row.weightKg)}</strong></div>)}{!report.byCategory.length && <p className="muted-note">Belum ada setoran terkonfirmasi.</p>}</article>
            <article className="report-chart"><h3>Lokasi pengumpulan</h3>{report.byBank.map((row) => <div className="report-bar-row" key={row.bankId}><span>{row.bankName}</span><div className="district-track"><div style={{ width: `${Math.max(3, (Number(row.weightKg) / maxWeight) * 100)}%` }} /></div><strong>{formatWeight(row.weightKg)}</strong></div>)}{!report.byBank.length && <p className="muted-note">Belum ada data lokasi.</p>}</article>
          </div>
          <div className="data-table-wrap report-monthly"><table className="data-table"><thead><tr><th>Bulan</th><th>Jumlah transaksi</th><th>Berat terkumpul</th><th>Nilai setoran</th></tr></thead><tbody>{report.byMonth.map((row) => <tr key={row.month}><td>{new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(new Date(`${row.month}-01T00:00:00`))}</td><td>{formatNumber(row.transactions)}</td><td>{formatWeight(row.weightKg)}</td><td>{money(row.totalValue)}</td></tr>)}{!report.byMonth.length && <tr><td colSpan="4" className="table-empty">Belum ada data bulanan.</td></tr>}</tbody></table></div>
        </>
      )}
    </section>
  );
}
