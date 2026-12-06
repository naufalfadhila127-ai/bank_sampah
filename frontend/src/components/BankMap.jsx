import { useEffect, useMemo } from 'react';
import L from 'leaflet';
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import { bankTypeLabel, statusLabel } from '../format.js';

const DEFAULT_CENTER = [-2.1316, 106.1167];
const MAP_BOUNDS = [[-2.22, 106.04], [-2.04, 106.21]];

function createBankIcon(type) {
  return L.divIcon({
    className: 'bank-marker-wrap',
    html: `<span class="bank-marker bank-marker--${type}"><span></span></span>`,
    iconSize: [30, 38],
    iconAnchor: [15, 34],
    popupAnchor: [0, -30]
  });
}

function MapBounds({ banks, userLocation, focusedBank }) {
  const map = useMap();

  useEffect(() => {
    if (focusedBank) {
      map.setView([focusedBank.latitude, focusedBank.longitude], 15);
      return;
    }
    const points = banks.map((bank) => [bank.latitude, bank.longitude]);
    if (userLocation) points.push([userLocation.latitude, userLocation.longitude]);
    if (points.length > 1) {
      map.fitBounds(points, { padding: [36, 36], maxZoom: 14 });
    } else if (points.length === 1) {
      map.setView(points[0], 14);
    }
  }, [banks, focusedBank, map, userLocation]);

  return null;
}

function directionsUrl(bank) {
  const destination = `${bank.latitude},${bank.longitude}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
}

export default function BankMap({
  banks,
  coverageBanks = banks,
  radiusKm = 3,
  userLocation = null,
  focusedBank = null,
  showCoverage = true,
  className = ''
}) {
  const icons = useMemo(() => new Map(
    ['induk', 'unit', 'tps3r', 'komunitas', 'lainnya'].map((type) => [type, createBankIcon(type)])
  ), []);

  return (
    <div className={`map-frame ${className}`}>
      <MapContainer
        center={DEFAULT_CENTER}
        zoom={12}
        minZoom={10}
        maxZoom={18}
        maxBounds={MAP_BOUNDS}
        maxBoundsViscosity={0.8}
        scrollWheelZoom
        className="bank-map"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapBounds banks={banks} userLocation={userLocation} focusedBank={focusedBank} />
        {showCoverage && coverageBanks.map((bank) => (
          <Circle
            key={`coverage-${bank.type}-${bank.id}`}
            center={[bank.latitude, bank.longitude]}
            radius={radiusKm * 1000}
            pathOptions={{ color: '#54a66b', fillColor: '#74bf83', fillOpacity: 0.055, weight: 1 }}
          />
        ))}
        {userLocation && (
          <Circle
            center={[userLocation.latitude, userLocation.longitude]}
            radius={90}
            pathOptions={{ color: '#4b83ef', fillColor: '#4b83ef', fillOpacity: 0.75, weight: 2 }}
          />
        )}
        {banks.map((bank) => (
          <Marker
            key={`${bank.type}-${bank.id}`}
            position={[bank.latitude, bank.longitude]}
            icon={icons.get(bank.type) || icons.get('lainnya')}
          >
            <Popup>
              <div className="map-popup">
                <strong>{bank.name}</strong>
                <span>{bankTypeLabel(bank.type)} · {statusLabel(bank.operationalStatus)}</span>
                <span>{bank.address}</span>
                {bank.contactPhone && <a href={`tel:${bank.contactPhone}`}>{bank.contactPhone}</a>}
                {bank.distanceKm !== null && bank.distanceKm !== undefined && (
                  <span>{bank.distanceKm.toLocaleString('id-ID')} km dari lokasi Anda</span>
                )}
                <a href={directionsUrl(bank)} target="_blank" rel="noreferrer">Petunjuk arah ↗</a>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
      <div className="map-attribution-note">Peta © OpenStreetMap</div>
    </div>
  );
}
