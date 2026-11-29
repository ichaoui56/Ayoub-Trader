export default function CustomerLoading() {
  return (
    <div className="client-page client-home customer-loading-grid" aria-busy="true" aria-label="Loading customer dashboard">
      <div className="customer-skeleton customer-skeleton-heading" />
      <div className="customer-skeleton customer-skeleton-balance" />
      <div className="customer-skeleton-stats"><div className="customer-skeleton" /><div className="customer-skeleton" /><div className="customer-skeleton" /><div className="customer-skeleton" /></div>
      <div className="customer-skeleton customer-skeleton-rooms" />
      <div className="customer-skeleton customer-skeleton-activity" />
    </div>
  );
}