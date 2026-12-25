export default function DashboardLoading() {
  return <div className="admin-overview admin-overview-loading" aria-busy="true" aria-label="Loading dashboard">
    <header className="admin-overview-header">
      <div><span className="admin-overview-skeleton admin-overview-skeleton-eyebrow" /><span className="admin-overview-skeleton admin-overview-skeleton-title" /><span className="admin-overview-skeleton admin-overview-skeleton-subtitle" /></div>
      <span className="admin-overview-skeleton admin-overview-skeleton-date" />
    </header>
    <section className="admin-overview-kpis" aria-hidden="true">
      {Array.from({ length: 4 }, (_, index) => <div className="admin-overview-kpi" key={index}><span className="admin-overview-skeleton admin-overview-skeleton-icon" /><span className="admin-overview-kpi-content"><span className="admin-overview-skeleton admin-overview-skeleton-label" /><span className="admin-overview-skeleton admin-overview-skeleton-value" /><span className="admin-overview-skeleton admin-overview-skeleton-note" /></span></div>)}
    </section>
    <section className="admin-overview-actions" aria-hidden="true">
      <span className="admin-overview-skeleton admin-overview-skeleton-heading" />
      <div className="admin-overview-action-grid">{Array.from({ length: 4 }, (_, index) => <span className="admin-overview-skeleton admin-overview-skeleton-action" key={index} />)}</div>
    </section>
    <section className="admin-overview-lower" aria-hidden="true">
      {Array.from({ length: 3 }, (_, index) => <div className="admin-overview-panel" key={index}><span className="admin-overview-skeleton admin-overview-skeleton-heading" />{Array.from({ length: 3 }, (_, row) => <span className="admin-overview-skeleton admin-overview-skeleton-row" key={row} />)}</div>)}
    </section>
  </div>;
}