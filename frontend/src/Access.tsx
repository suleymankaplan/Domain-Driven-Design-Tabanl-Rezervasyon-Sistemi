import { useEffect, useState } from 'react';
import { login, logout } from './api/client';
import { App } from './App';

const accounts = { misafir1: 'Misafir 1', misafir2: 'Misafir 2', resepsiyon: 'Resepsiyon' };

export function Access() {
  const [user, setUser] = useState<keyof typeof accounts>('misafir1');
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const end = () => { setActive(false); setError('Oturum sona erdi. Tekrar giriş yapın.'); };
    window.addEventListener('session-ended', end);
    return () => window.removeEventListener('session-ended', end);
  }, []);
  if (active) return <>
    <div className="container account-bar">
      <strong>{accounts[user]}</strong>
      <button className="btn btn-secondary btn-sm" disabled={busy} onClick={async () => {
        setBusy(true);
        try { await logout(); }
        catch { setError('Yerel oturum kapandı. Sunucuya ulaşılamadı.'); }
        finally { setActive(false); setBusy(false); }
      }}>Çıkış yap</button>
    </div>
    <App isStaff={user === 'resepsiyon'} />
  </>;
  return <main className="login-shell">
    <form className="card section-card login-panel" onSubmit={async event => {
      event.preventDefault();
      const password = String(new FormData(event.currentTarget).get('password'));
      setError('');
      setBusy(true);
      try { await login(user, password); setActive(true); }
      catch (e) { setError(e instanceof Error ? e.message : 'Giriş yapılamadı.'); }
      finally { setBusy(false); }
    }}>
      <span className="section-step">Otel rezervasyonu</span>
      <h1 className="section-title">Hesabınıza giriş yapın</h1>
      <label className="form-field">Hesap
        <select className="form-input" disabled={busy} value={user}
          onChange={e => setUser(e.target.value as keyof typeof accounts)}>
          {Object.entries(accounts).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <label className="form-field">Erişim anahtarı
        <input className="form-input" name="password" type="password" autoComplete="current-password" required />
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="btn btn-primary" disabled={busy}>{busy ? 'Bağlanıyor…' : 'Giriş yap'}</button>
    </form>
  </main>;
}
