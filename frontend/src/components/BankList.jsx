import { ArrowUpRight, Clock3, MapPin, Phone } from 'lucide-react';
import { bankTypeLabel, statusLabel } from '../format.js';

function directionsUrl(bank) {
  const destination = `${bank.latitude},${bank.longitude}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
}

export default function BankList({ banks, loading, nearby, onSelectBank }) {
  if (loading) {
    return <div className="empty-list"><span className="loader" /> Memuat lokasi bank sampah…</div>;
  }
  if (banks.length === 0) {
    return (
      <div className="empty-list">
        <MapPin size={20} />
        <strong>{nearby ? 'Belum ada lokasi pada jangkauan ini' : 'Lokasi tidak ditemukan'}</strong>
        <span>Coba ubah filter wilayah atau radius layanan.</span>
      </div>
    );
  }

  return (
    <div className="bank-list">
      {banks.map((bank) => (
        <article className="bank-list-item" key={`${bank.type}-${bank.id}`}>
          <button className={`list-pin list-pin--${bank.type}`} onClick={() => onSelectBank(bank)} aria-label={`Lihat ${bank.name} di peta`}>
            <MapPin size={17} />
          </button>
          <div className="bank-list-copy">
            <div className="bank-list-heading">
              <h3>{bank.name}</h3>
              <span className={`status-pill status-pill--${bank.operationalStatus}`}>{statusLabel(bank.operationalStatus)}</span>
            </div>
            <p className="bank-list-type">{bankTypeLabel(bank.type)}{bank.district ? ` · ${bank.district}` : ''}</p>
            <p className="bank-list-address">{bank.address}</p>
            <div className="bank-list-meta">
              {bank.serviceHours && <span><Clock3 size={13} /> {bank.serviceHours}</span>}
              {bank.contactPhone && <a href={`tel:${bank.contactPhone}`}><Phone size={13} /> {bank.contactPhone}</a>}
              {bank.distanceKm !== null && bank.distanceKm !== undefined && (
                <span className="distance-chip">{bank.distanceKm.toLocaleString('id-ID')} km</span>
              )}
            </div>
          </div>
          <a className="direction-link" href={directionsUrl(bank)} target="_blank" rel="noreferrer" aria-label={`Petunjuk arah ke ${bank.name}`}>
            <ArrowUpRight size={16} />
          </a>
        </article>
      ))}
    </div>
  );
}
