import { useState } from 'react';
import { DOMAIN_RULES } from '../utils/format';

export function DomainRulesPanel() {
  const [isOpen, setIsOpen] = useState(true);

  return (
    <section
      className="card rules-panel"
      aria-labelledby="domain-rules-heading"
    >
      <div className="rules-panel-header">
        <div>
          <h2 id="domain-rules-heading" className="rules-panel-title">
            Aktif İş Kuralları (DDD Invariants)
          </h2>
          <p className="rules-panel-subtitle">
            Formda tarayıcı kısıtlamaları (<code>noValidate</code>) kapalıdır;
            geçersiz tarih, kapasite aşımı veya çakışma göndererek sunucu domain
            kurallarını doğrudan test edebilirsiniz.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-controls="domain-rules-content"
        >
          {isOpen ? 'Gizle' : `Kuralları Göster (${DOMAIN_RULES.length})`}
        </button>
      </div>

      {isOpen && (
        <div id="domain-rules-content" className="rules-grid">
          {DOMAIN_RULES.map((rule) => (
            <div key={rule.code} className="rule-item">
              <div className="rule-item-top">
                <code className="rule-code">{rule.code}</code>
                <span className="rule-layer">{rule.layer}</span>
              </div>
              <div className="rule-title">{rule.title}</div>
              <p className="rule-desc">{rule.description}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
