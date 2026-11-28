import type { HealthResponse } from '../types/api';

interface HeaderProps {
  health: HealthResponse | null;
  healthStatus: 'loading' | 'online' | 'offline';
  onRefreshAll: () => void;
  isRefreshing: boolean;
}

export function Header({
  health,
  healthStatus,
  onRefreshAll,
  isRefreshing,
}: HeaderProps) {
  const storageLabel =
    health?.storage === 'postgres'
      ? 'PostgreSQL'
      : health?.storage === 'memory'
        ? 'Bellek (In-Memory)'
        : null;

  return (
    <header className="app-header">
      <div className="container header-inner">
        <div className="header-brand">
          <div className="brand-eyebrow">
            <span className="brand-pill">Domain-Driven Design</span>
            <span className="brand-sep">•</span>
            <span className="brand-context">Reservation Bounded Context</span>
          </div>
          <h1 className="header-title">
            Otel Odası Rezervasyon Sistemi — DDD MVP
          </h1>
          <p className="header-subtitle">
            Katmanlı DDD mimarisi (Aggregate Root, Value Objects ve Domain
            Events) ile canlı iş kuralı doğrulaması ve bildirim simülasyonu
          </p>
        </div>

        <div className="header-status-group">
          <div
            className={`health-badge health-badge--${healthStatus}`}
            data-testid="health-status"
            role="status"
            aria-live="polite"
          >
            <span className="health-dot" aria-hidden="true" />
            <div className="health-text">
              <span className="health-label">
                {healthStatus === 'loading' && 'Backend kontrol ediliyor…'}
                {healthStatus === 'online' && 'Backend Bağlı'}
                {healthStatus === 'offline' && 'Backend Bağlantısı Yok'}
              </span>
              {healthStatus === 'online' && storageLabel && (
                <span className="health-storage">
                  Depolama: <strong>{storageLabel}</strong>
                </span>
              )}
              {healthStatus === 'offline' && (
                <span className="health-storage">API erişilemiyor</span>
              )}
            </div>
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onRefreshAll}
            disabled={isRefreshing}
          >
            {isRefreshing ? 'Yenileniyor…' : 'Verileri Yenile'}
          </button>
        </div>
      </div>
    </header>
  );
}
