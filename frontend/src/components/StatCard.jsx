export default function StatCard({ icon: Icon, label, value, suffix = '', detail, tone = 'green' }) {
  return (
    <article className="stat-card">
      <div className={`stat-icon stat-icon--${tone}`}><Icon size={19} strokeWidth={1.8} /></div>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}<span>{suffix}</span></div>
      <div className="stat-detail">{detail}</div>
    </article>
  );
}
