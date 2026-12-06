import { useState } from 'react';
import { ArrowRight, Leaf, LockKeyhole, Mail, ShieldCheck, UserRound } from 'lucide-react';

export default function AuthPage({ onLogin, onRegister, onBack, error, busy, banks = [] }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    phoneNumber: '',
    district: '',
    kelurahan: '',
    homeBankId: ''
  });
  const isRegister = mode === 'register';

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function submit(event) {
    event.preventDefault();
    if (isRegister) onRegister(form);
    else onLogin({ email: form.email, password: form.password });
  }

  return (
    <div className="auth-page">
      <button className="auth-back" onClick={onBack}>← Kembali ke SIBAS</button>
      <section className="auth-card">
        <div className="auth-brand"><span><Leaf size={22} /></span><strong>SIBAS</strong></div>
        <span className="eyebrow">{isRegister ? 'GABUNG GERAKAN HIJAU' : 'SELAMAT DATANG KEMBALI'}</span>
        <h1>{isRegister ? 'Buat akun nasabah' : 'Masuk ke akun'}</h1>
        <p>{isRegister ? 'Daftar untuk melihat saldo, riwayat setoran, dan jadwal bank sampah.' : 'Masuk dengan akun resmi SIBAS. Menu administrator dan pengelola tampil sesuai hak akses akun Anda.'}</p>
        <form className="auth-form" onSubmit={submit}>
          {isRegister && (
            <>
              <label>Nama lengkap<input required minLength="2" maxLength="100" value={form.fullName} onChange={(event) => update('fullName', event.target.value)} autoComplete="name" /></label>
              <div className="auth-row">
                <label>Kecamatan<input maxLength="80" value={form.district} onChange={(event) => update('district', event.target.value)} /></label>
                <label>Kelurahan<input maxLength="80" value={form.kelurahan} onChange={(event) => update('kelurahan', event.target.value)} /></label>
              </div>
              <label>Nomor telepon<input maxLength="25" value={form.phoneNumber} onChange={(event) => update('phoneNumber', event.target.value)} autoComplete="tel" /></label>
              <label>Bank sampah pilihan (opsional)<select value={form.homeBankId} onChange={(event) => update('homeBankId', event.target.value)}><option value="">Pilih nanti</option>{banks.filter((bank) => bank.operationalStatus === 'aktif' && bank.type !== 'tps3r').map((bank) => <option key={`${bank.type}-${bank.id}`} value={bank.id}>{bank.name}</option>)}</select><small>Memilih bank membantu pengelola menghubungkan akun Anda ke layanan setoran.</small></label>
            </>
          )}
          <label><span>Email</span><div className="input-with-icon"><Mail size={15} /><input type="email" required autoComplete="email" value={form.email} onChange={(event) => update('email', event.target.value)} /></div></label>
          <label><span>Kata sandi</span><div className="input-with-icon"><LockKeyhole size={15} /><input type="password" required minLength={isRegister ? 10 : 1} autoComplete={isRegister ? 'new-password' : 'current-password'} value={form.password} onChange={(event) => update('password', event.target.value)} /></div>{isRegister && <small>Minimal 10 karakter.</small>}</label>
          {error && <div className="inline-form-error" role="alert">{error}</div>}
          <button className="primary-button auth-submit" disabled={busy}>{busy ? 'Memproses…' : isRegister ? 'Daftar sebagai nasabah' : 'Masuk'} <ArrowRight size={16} /></button>
        </form>
        {!isRegister && <div className="auth-admin-note"><ShieldCheck size={15} /><span>Akun administrator dibuat secara aman melalui proses bootstrap backend, bukan dari pendaftaran nasabah.</span></div>}
        <div className="auth-switch">
          {isRegister ? 'Sudah punya akun?' : 'Belum menjadi nasabah?'}
          <button onClick={() => setMode(isRegister ? 'login' : 'register')}>{isRegister ? 'Masuk' : 'Daftar nasabah'}</button>
        </div>
        <div className="auth-privacy"><UserRound size={14} /> Data akun digunakan untuk layanan bank sampah SIBAS.</div>
      </section>
    </div>
  );
}
