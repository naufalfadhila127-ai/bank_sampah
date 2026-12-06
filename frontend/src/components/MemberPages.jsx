import { useEffect, useState } from 'react';
import { ArrowDownToLine, ArrowRight, ArrowUpFromLine, Bell, BookOpen, Bookmark, CalendarDays, Check, Clock3, Heart, MapPin, Recycle, Wallet } from 'lucide-react';
import { apiRequest } from '../api.js';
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

const pickupStatus = (status) => ({
  requested: 'Menunggu diproses',
  scheduled: 'Terjadwal',
  in_progress: 'Dalam perjalanan',
  completed: 'Selesai',
  rejected: 'Ditolak',
  cancelled: 'Dibatalkan'
}[status] || status);

function PageIntro({ eyebrow, title, description, icon: Icon }) {
  return (
    <div className="module-intro">
      <div className="module-intro-icon"><Icon size={20} /></div>
      <div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2><p>{description}</p></div>
    </div>
  );
}

export function WasteInformationPage({ banks }) {
  const [bankId, setBankId] = useState('');
  const [categories, setCategories] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const serviceBanks = banks.filter((bank) => bank.type !== 'tps3r');

  useEffect(() => {
    if (!bankId && serviceBanks.length) setBankId(String(serviceBanks[0].id));
  }, [serviceBanks, bankId]);

  useEffect(() => {
    let active = true;
    const query = bankId ? `?bankId=${encodeURIComponent(bankId)}` : '';
    setLoading(true);
    apiRequest(`/categories${query}`)
      .then((rows) => { if (active) { setCategories(rows); setError(''); } })
      .catch((loadError) => { if (active) setError(loadError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [bankId]);

  return (
    <>
      <section className="panel module-panel">
        <div className="module-panel-heading">
          <PageIntro eyebrow="PANDUAN SETORAN" title="Kenali jenis sampah" description="Harga dan ketentuan dapat berbeda menurut kebijakan bank sampah." icon={Recycle} />
          <label className="compact-select"><span>Harga di bank</span><select value={bankId} onChange={(event) => setBankId(event.target.value)}><option value="">Pilih bank sampah</option>{serviceBanks.map((bank) => <option key={`${bank.type}-${bank.id}`} value={bank.id}>{bank.name}</option>)}</select></label>
        </div>
        {error && <div className="error-banner">{error}</div>}
        {loading ? <div className="module-empty">Memuat informasi kategori…</div> : (
          <div className="category-grid">
            {categories.map((category) => (
              <article className="category-card" key={category.code}>
                <div className={`category-symbol category-symbol--${category.code}`}><Recycle size={19} /></div>
                <div className="category-title"><h3>{category.name}</h3><span>{category.unit}</span></div>
                <p>{category.description || 'Dapat dikelola sesuai kebijakan bank sampah.'}</p>
                <div className="category-price">
                  <span>Harga beli</span>
                  {category.pricePerKg === null ? <strong>Hubungi bank</strong> : <strong>{money(category.pricePerKg)} <small>/{category.unit}</small></strong>}
                </div>
                <div className="acceptance-rules"><strong>Ketentuan penerimaan</strong><span>{category.bankRules || category.defaultRules || 'Pastikan material bersih dan terpilah.'}</span></div>
                {category.serviceActive === false && <span className="category-unavailable">Tidak diterima di bank ini</span>}
              </article>
            ))}
            {!categories.length && !loading && <div className="module-empty">Informasi kategori belum tersedia.</div>}
          </div>
        )}
      </section>
      <div className="information-note"><Recycle size={16} /> Harga merupakan kebijakan masing-masing bank sampah dan dapat berubah sewaktu-waktu.</div>
    </>
  );
}

export function SchedulePage({ account, banks }) {
  const [items, setItems] = useState([]);
  const [bankId, setBankId] = useState('');
  const [reminders, setReminders] = useState(new Set());
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const query = bankId ? `?bankId=${bankId}` : '';
    setLoading(true);
    const requests = [apiRequest(`/schedules${query}`)];
    if (account?.role === 'customer') requests.push(apiRequest('/customer/schedule-reminders'));
    Promise.all(requests)
      .then(([rows, reminderIds]) => {
        if (active) {
          setItems(rows);
          if (reminderIds) setReminders(new Set(reminderIds));
          setError('');
        }
      })
      .catch((loadError) => { if (active) setError(loadError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [bankId, account?.role]);

  async function toggleReminder(scheduleId) {
    setBusyId(scheduleId);
    try {
      if (reminders.has(scheduleId)) {
        await apiRequest(`/schedules/${scheduleId}/reminder`, { method: 'DELETE' });
        setReminders((current) => {
          const next = new Set(current);
          next.delete(scheduleId);
          return next;
        });
      } else {
        await apiRequest(`/schedules/${scheduleId}/reminder`, { method: 'POST', body: {} });
        setReminders((current) => new Set(current).add(scheduleId));
      }
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="panel module-panel">
      <div className="module-panel-heading">
        <PageIntro eyebrow="JADWAL LAYANAN" title="Setor dan jemput sampah" description="Temukan jam layanan, lokasi pengumpulan, dan jadwal penjemputan." icon={CalendarDays} />
        <label className="compact-select"><span>Filter bank</span><select value={bankId} onChange={(event) => setBankId(event.target.value)}><option value="">Semua bank</option>{banks.filter((bank) => bank.type !== 'tps3r').map((bank) => <option key={`${bank.type}-${bank.id}`} value={bank.id}>{bank.name}</option>)}</select></label>
      </div>
      {error && <div className="error-banner">{error}</div>}
      {loading ? <div className="module-empty">Memuat jadwal…</div> : (
        <div className="schedule-list">
          {items.map((item) => (
            <article className="schedule-card" key={item.id}>
              <div className={`schedule-type-icon schedule-type-icon--${item.type}`}><CalendarDays size={18} /></div>
              <div className="schedule-main">
                <span className="schedule-kind">{item.type === 'pickup' ? 'PENJEMPUTAN' : 'PENYETORAN'}</span>
                <h3>{item.title}</h3>
                <div className="schedule-detail"><Clock3 size={14} /> {dateTime(item.startAt)}{item.endAt ? ` — ${dateTime(item.endAt)}` : ''}</div>
                <div className="schedule-detail"><MapPin size={14} /> {item.location} · {item.bankName}</div>
                {item.notes && <p>{item.notes}</p>}
              </div>
              <div className="schedule-actions">
                {item.contactPhone && <a className="text-button" href={`tel:${item.contactPhone}`}>Hubungi bank</a>}
                {account?.role === 'customer' && (
                  <button className={`outline-button ${reminders.has(item.id) ? 'reminder-enabled' : ''}`} onClick={() => toggleReminder(item.id)} disabled={busyId === item.id}>
                    {reminders.has(item.id) ? <Check size={14} /> : <Bell size={14} />}
                    {busyId === item.id ? 'Menyimpan…' : reminders.has(item.id) ? 'Diingatkan' : 'Ingatkan saya'}
                  </button>
                )}
              </div>
            </article>
          ))}
          {!items.length && <div className="module-empty">Belum ada jadwal mendatang. Silakan cek kembali nanti.</div>}
        </div>
      )}
      {account?.role !== 'customer' && <p className="muted-note">Masuk sebagai nasabah untuk mengaktifkan pengingat jadwal di dalam aplikasi.</p>}
    </section>
  );
}

export function EducationPage() {
  const [articles, setArticles] = useState([]);
  const [selected, setSelected] = useState(null);
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [error, setError] = useState('');
  const [busyActions, setBusyActions] = useState({});

  useEffect(() => {
    apiRequest('/articles')
      .then(setArticles)
      .catch((loadError) => setError(loadError.message));
  }, []);

  async function toggleEngagement(article, action) {
    const key = `${article.id}-${action}`;
    if (busyActions[key]) return;
    setBusyActions((current) => ({ ...current, [key]: true }));
    setError('');
    try {
      const active = action === 'like' ? article.liked : article.saved;
      const updated = await apiRequest(`/articles/${article.id}/${action}`, {
        method: active ? 'DELETE' : 'PUT'
      });
      setArticles((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyActions((current) => ({ ...current, [key]: false }));
    }
  }

  const visibleArticles = showSavedOnly ? articles.filter((article) => article.saved) : articles;

  return (
    <section className="panel module-panel">
      <PageIntro eyebrow="BELAJAR BERSAMA" title="Edukasi pengelolaan sampah" description="Langkah sederhana untuk menjaga lingkungan dimulai dari rumah." icon={BookOpen} />
      {error && <div className="error-banner">{error}</div>}
      <div className="article-filter-bar">
        <div className="article-filter-tabs" role="group" aria-label="Filter artikel">
          <button className={!showSavedOnly ? 'article-filter-tab article-filter-tab--active' : 'article-filter-tab'} onClick={() => setShowSavedOnly(false)}>Semua artikel</button>
          <button className={showSavedOnly ? 'article-filter-tab article-filter-tab--active' : 'article-filter-tab'} onClick={() => setShowSavedOnly(true)}><Bookmark size={13} /> Tersimpan</button>
        </div>
        <span className="article-result-count">{showSavedOnly ? visibleArticles.length : articles.length} artikel</span>
      </div>
      {!articles.length && !error ? (
        <div className="education-starters">
          <article><span>01</span><h3>Pilah dari rumah</h3><p>Siapkan wadah terpisah untuk sampah organik, anorganik, dan residu. Pastikan sampah daur ulang kering dan bersih.</p></article>
          <article><span>02</span><h3>Kurangi sekali pakai</h3><p>Bawa tas belanja, botol minum, dan wadah guna ulang untuk mengurangi timbulan sampah plastik.</p></article>
          <article><span>03</span><h3>Setor secara rutin</h3><p>Simpan material daur ulang dengan aman lalu setorkan ke bank sampah sesuai jadwal layanan.</p></article>
        </div>
      ) : (
        <div className="article-grid">
          {visibleArticles.map((article) => (
            <article className="article-card" key={article.id}>
              <span className="article-category">{article.category}</span>
              <h3>{article.title}</h3>
              <p>{article.summary}</p>
              <div className="article-engagement">
                <button
                  type="button"
                  className={`article-engagement-button ${article.liked ? 'article-engagement-button--liked' : ''}`}
                  aria-label={article.liked ? `Batal suka ${article.title}` : `Sukai ${article.title}`}
                  aria-pressed={article.liked}
                  disabled={Boolean(busyActions[`${article.id}-like`])}
                  onClick={() => toggleEngagement(article, 'like')}
                >
                  <Heart size={15} fill={article.liked ? 'currentColor' : 'none'} />
                  <span>{article.liked ? 'Disukai' : 'Suka'}</span>
                  <span className="article-like-count">{formatNumber(article.likes)}</span>
                </button>
                <button
                  type="button"
                  className={`article-engagement-button ${article.saved ? 'article-engagement-button--saved' : ''}`}
                  aria-label={article.saved ? `Hapus ${article.title} dari tersimpan` : `Simpan ${article.title}`}
                  aria-pressed={article.saved}
                  disabled={Boolean(busyActions[`${article.id}-save`])}
                  onClick={() => toggleEngagement(article, 'save')}
                >
                  <Bookmark size={15} fill={article.saved ? 'currentColor' : 'none'} />
                  <span>{article.saved ? 'Tersimpan' : 'Simpan'}</span>
                </button>
              </div>
              <button className="text-button" onClick={() => setSelected(selected?.id === article.id ? null : article)}>
                {selected?.id === article.id ? 'Tutup artikel' : 'Baca artikel'} <ArrowRight size={14} />
              </button>
              {selected?.id === article.id && <div className="article-content">{article.content}</div>}
            </article>
          ))}
          {!visibleArticles.length && <div className="module-empty">{showSavedOnly ? 'Belum ada artikel tersimpan di browser ini.' : 'Belum ada artikel.'}</div>}
        </div>
      )}
      <div className="education-footer"><BookOpen size={15} /> Artikel lingkungan dikelola oleh administrator SIBAS.</div>
    </section>
  );
}

export function WalletPage() {
  const [wallet, setWallet] = useState({ totalBalance: 0, totalIncome: 0, balances: [] });
  const [transactions, setTransactions] = useState([]);
  const [bankId, setBankId] = useState('');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const [nextWallet, nextTransactions] = await Promise.all([
        apiRequest('/customer/wallet'),
        apiRequest('/customer/transactions')
      ]);
      setWallet(nextWallet);
      setTransactions(nextTransactions);
      if (!bankId && nextWallet.balances.length) setBankId(String(nextWallet.balances[0].bankId));
      setError('');
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  const selectedBalance = wallet.balances.find((item) => String(item.bankId) === bankId);

  async function submitWithdrawal(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await apiRequest('/customer/withdrawals', {
        method: 'POST',
        body: { bankId: Number(bankId), amount: Number(amount) }
      });
      setSuccess('Permintaan penarikan berhasil diajukan dan menunggu persetujuan bank sampah.');
      setAmount('');
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  function printReceipt(transaction) {
    const popup = window.open('', '_blank', 'width=520,height=680');
    if (!popup) {
      setError('Izinkan pop-up browser untuk mencetak bukti transaksi.');
      return;
    }
    const escape = (text) => String(text ?? '').replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[character]));
    popup.document.write(`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Bukti ${escape(transaction.receiptCode)}</title><style>body{font:14px Arial,sans-serif;max-width:440px;margin:40px auto;color:#26382c}h1{font-size:20px;color:#327b46}hr{border:0;border-top:1px dashed #aaa;margin:20px 0}dl{display:grid;grid-template-columns:1fr 1fr;gap:12px}dt{color:#777}dd{margin:0;text-align:right;font-weight:bold}.foot{margin-top:24px;color:#68756b;font-size:12px;text-align:center}</style></head><body><h1>Bukti Setoran SIBAS</h1><p>${escape(transaction.bankName)}</p><hr><dl><dt>Kode transaksi</dt><dd>${escape(transaction.receiptCode)}</dd><dt>Tanggal</dt><dd>${escape(new Date(transaction.eventDate).toLocaleString('id-ID'))}</dd><dt>Jenis sampah</dt><dd>${escape(transaction.category)}</dd><dt>Berat</dt><dd>${escape(formatWeight(transaction.weightKg))}</dd><dt>Harga/kg</dt><dd>${escape(money(transaction.pricePerKg))}</dd><dt>Total nilai</dt><dd>${escape(money(transaction.amount))}</dd><dt>Status</dt><dd>${escape(statusLabel(transaction.status))}</dd></dl><hr><p class="foot">Terima kasih telah memilah dan menyetorkan sampah.</p><script>window.onload=()=>window.print()</script></body></html>`);
    popup.document.close();
  }

  return (
    <>
      {error && <div className="error-banner" role="alert">{error}</div>}
      {success && <div className="success-banner"><Check size={15} /> {success}</div>}
      <div className="wallet-summary-grid">
        <article className="wallet-highlight"><div className="wallet-highlight-icon"><Wallet size={20} /></div><span>Saldo saat ini</span><strong>{money(wallet.totalBalance)}</strong><small>Saldo tersedia di semua bank</small></article>
        <article className="wallet-total-card"><span>Total pendapatan setoran</span><strong>{money(wallet.totalIncome)}</strong><small>Akumulasi setoran yang dikonfirmasi</small></article>
        <article className="wallet-total-card"><span>Bank dengan saldo</span><strong>{formatNumber(wallet.balances.length)}</strong><small>Saldo dapat ditarik dari bank terkait</small></article>
      </div>
      <section className="wallet-content-grid">
        <article className="panel module-panel">
          <PageIntro eyebrow="MUTASI TABUNGAN" title="Riwayat transaksi" description="Setoran menambah saldo saat dikonfirmasi; penarikan menunggu persetujuan." icon={ArrowDownToLine} />
          {loading ? <div className="module-empty">Memuat transaksi…</div> : (
            <div className="data-table-wrap"><table className="data-table"><thead><tr><th>Tanggal</th><th>Aktivitas</th><th>Lokasi</th><th>Nilai</th><th>Status</th><th>Bukti</th></tr></thead><tbody>
              {transactions.map((transaction) => (
                <tr key={`${transaction.type}-${transaction.id}`}>
                  <td>{dateTime(transaction.eventDate)}</td>
                  <td><span className={`transaction-kind transaction-kind--${transaction.type}`}>{transaction.type === 'deposit' ? 'Setoran' : 'Penarikan'}</span>{transaction.category && <small>{transaction.category}{transaction.weightKg ? ` · ${formatWeight(transaction.weightKg)}` : ''}</small>}</td>
                  <td>{transaction.bankName}</td>
                  <td className={transaction.type === 'withdrawal' ? 'negative-value' : 'positive-value'}>{transaction.type === 'withdrawal' ? '−' : '+'}{money(transaction.amount)}</td>
                  <td><span className={`status-pill status-pill--${transaction.status}`}>{statusLabel(transaction.status)}</span></td>
                  <td>{transaction.receiptCode && transaction.status === 'confirmed' ? <button className="table-action" onClick={() => printReceipt(transaction)}>Cetak</button> : '—'}</td>
                </tr>
              ))}
              {!transactions.length && <tr><td colSpan="6" className="table-empty">Belum ada transaksi.</td></tr>}
            </tbody></table></div>
          )}
        </article>
        <aside className="panel withdrawal-panel">
          <PageIntro eyebrow="PENARIKAN SALDO" title="Ajukan penarikan" description="Saldo baru berkurang setelah permintaan disetujui." icon={ArrowUpFromLine} />
          <form className="stack-form" onSubmit={submitWithdrawal}>
            <label>Bank sampah<select required value={bankId} onChange={(event) => setBankId(event.target.value)}><option value="">Pilih saldo bank</option>{wallet.balances.map((item) => <option key={item.bankId} value={item.bankId}>{item.bankName} · tersedia {money(item.availableBalance)}</option>)}</select></label>
            <div className="available-balance">Saldo tersedia<strong>{money(selectedBalance?.availableBalance || 0)}</strong></div>
            <label>Jumlah penarikan (Rp)<input type="number" min="1" step="1" max={selectedBalance?.availableBalance || undefined} required value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
            <button className="primary-button" disabled={busy || !selectedBalance || Number(amount) > selectedBalance.availableBalance}>{busy ? 'Mengajukan…' : 'Ajukan penarikan'}</button>
          </form>
          <div className="withdrawal-hint">Permintaan yang menunggu tetap terlihat pada saldo, tetapi mengurangi saldo tersedia untuk permintaan berikutnya.</div>
        </aside>
      </section>
    </>
  );
}

export function CustomerPickupsPage({ banks }) {
  const [pickups, setPickups] = useState([]);
  const [bankId, setBankId] = useState('');
  const [address, setAddress] = useState('');
  const [requestedFor, setRequestedFor] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    try { setPickups(await apiRequest('/customer/pickups')); }
    catch (loadError) { setError(loadError.message); }
  }
  useEffect(() => { load(); }, []);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await apiRequest('/customer/pickups', {
        method: 'POST',
        body: { bankId: Number(bankId), address, requestedFor, notes }
      });
      setAddress('');
      setRequestedFor('');
      setNotes('');
      setSuccess('Permintaan penjemputan tersimpan dan menunggu konfirmasi pengelola.');
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function cancel(id) {
    try {
      await apiRequest(`/customer/pickups/${id}/cancel`, { method: 'PATCH', body: {} });
      await load();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  const minDate = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  return (
    <>
      {error && <div className="error-banner">{error}</div>}
      {success && <div className="success-banner"><Check size={15} /> {success}</div>}
      <section className="pickup-layout">
        <article className="panel module-panel">
          <PageIntro eyebrow="LAYANAN JEMPUT" title="Ajukan penjemputan" description="Pilih bank sampah yang melayani wilayah Anda." icon={MapPin} />
          <form className="stack-form" onSubmit={submit}>
            <label>Bank sampah<select required value={bankId} onChange={(event) => setBankId(event.target.value)}><option value="">Pilih bank</option>{banks.filter((bank) => bank.operationalStatus === 'aktif' && bank.type !== 'tps3r').map((bank) => <option key={`${bank.type}-${bank.id}`} value={bank.id}>{bank.name} · {bank.district}</option>)}</select></label>
            <label>Alamat lengkap<input required minLength="8" maxLength="255" value={address} onChange={(event) => setAddress(event.target.value)} placeholder="Nama jalan, nomor, kelurahan" /></label>
            <label>Waktu yang diinginkan<input type="datetime-local" required min={minDate} value={requestedFor} onChange={(event) => setRequestedFor(event.target.value)} /></label>
            <label>Catatan<textarea rows="3" maxLength="500" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Jenis dan perkiraan jumlah sampah" /></label>
            <button className="primary-button" disabled={busy}>{busy ? 'Mengirim…' : 'Kirim permintaan'}</button>
          </form>
        </article>
        <article className="panel module-panel">
          <PageIntro eyebrow="STATUS LAYANAN" title="Riwayat penjemputan" description="Pantau perkembangan permintaan Anda." icon={Clock3} />
          <div className="pickup-list">
            {pickups.map((pickup) => (
              <div className="pickup-row" key={pickup.id}>
                <div><strong>{pickup.bankName}</strong><span>{dateTime(pickup.requestedFor)}</span><small>{pickup.address}</small></div>
                <span className={`status-pill status-pill--${pickup.status}`}>{pickupStatus(pickup.status)}</span>
                {pickup.status === 'requested' && <button className="table-action danger-action" onClick={() => cancel(pickup.id)}>Batalkan</button>}
              </div>
            ))}
            {!pickups.length && <div className="module-empty">Belum ada permintaan penjemputan.</div>}
          </div>
        </article>
      </section>
    </>
  );
}

export function NotificationMenu({ account }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const unread = items.filter((item) => !item.readAt).length;

  useEffect(() => {
    if (!open || !account) return undefined;
    let active = true;
    apiRequest('/notifications')
      .then((rows) => { if (active) { setItems(rows); setError(''); } })
      .catch((loadError) => { if (active) setError(loadError.message); });
    return () => { active = false; };
  }, [open, account]);

  async function markRead(item) {
    if (item.readAt || typeof item.id !== 'number') return;
    try {
      await apiRequest(`/notifications/${item.id}/read`, { method: 'PATCH', body: {} });
      setItems((current) => current.map((notification) => notification.id === item.id ? { ...notification, readAt: new Date().toISOString() } : notification));
    } catch (requestError) { setError(requestError.message); }
  }

  if (!account) return null;
  return (
    <div className="notification-menu-wrap">
      <button className="icon-button notification-button" aria-label="Notifikasi" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <Bell size={18} />{unread > 0 && <i />}
      </button>
      {open && (
        <div className="notification-popover">
          <div className="notification-popover-heading"><strong>Notifikasi</strong><span>{unread} belum dibaca</span></div>
          {error && <div className="notification-error">{error}</div>}
          <div className="notification-list">
            {items.map((item) => (
              <button className={`notification-item ${item.readAt ? '' : 'notification-item--unread'}`} key={item.id} onClick={() => markRead(item)}>
                <span className="notification-item-dot" />
                <span><strong>{item.title}</strong><small>{item.message}</small><small>{dateTime(item.createdAt)}</small></span>
              </button>
            ))}
            {!items.length && !error && <div className="notification-empty">Belum ada notifikasi atau pengingat.</div>}
          </div>
        </div>
      )}
    </div>
  );
}
