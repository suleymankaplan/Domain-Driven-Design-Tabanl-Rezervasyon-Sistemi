export interface DomainErrorState {
  code: string;
  message: string;
  status?: number;
}

interface DomainErrorAlertProps {
  error: DomainErrorState | null;
  title?: string;
  onDismiss?: () => void;
  testId?: string;
}

export function DomainErrorAlert({
  error,
  title = 'Kural İhlali (Domain Error)',
  onDismiss,
  testId = 'domain-error-alert',
}: DomainErrorAlertProps) {
  if (!error) return null;

  return (
    <div
      className="domain-error-alert"
      role="alert"
      aria-live="assertive"
      data-testid={testId}
    >
      <div className="domain-error-icon" aria-hidden="true">
        !
      </div>
      <div className="domain-error-body">
        <div className="domain-error-header">
          <strong className="domain-error-title">{title}</strong>
          <div className="domain-error-badges">
            <code className="error-code-badge">{error.code}</code>
            {typeof error.status === 'number' && error.status > 0 && (
              <span className="http-status-badge">HTTP {error.status}</span>
            )}
          </div>
        </div>
        <p className="domain-error-message">{error.message}</p>
      </div>
      {onDismiss && (
        <button
          type="button"
          className="domain-error-dismiss"
          onClick={onDismiss}
          aria-label="Hata mesajını kapat"
        >
          ×
        </button>
      )}
    </div>
  );
}
