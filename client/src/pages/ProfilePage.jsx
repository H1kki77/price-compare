// профіль: дані користувача, історія розрахунків і відстежувані товари
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { errorText } from '../api';
import { useAuth } from '../AuthContext';
import { formatPrice, formatDate } from '../utils';

export default function ProfilePage() {
  const [tab, setTab] = useState('history');
  const { logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="container profile-layout">
      <aside className="card side-menu">
        <button className={tab === 'profile' ? 'active' : ''} onClick={() => setTab('profile')}>Мій профіль</button>
        <button className={tab === 'history' ? 'active' : ''} onClick={() => setTab('history')}>Історія розрахунків</button>
        <button className={tab === 'favorites' ? 'active' : ''} onClick={() => setTab('favorites')}>Відстежувані товари</button>
        <hr />
        <button className="danger" onClick={() => { logout(); navigate('/'); }}>Вийти</button>
      </aside>
      <section className="card">
        {tab === 'profile' && <ProfileForm />}
        {tab === 'history' && <History />}
        {tab === 'favorites' && <Favorites />}
      </section>
    </div>
  );
}

function ProfileForm() {
  const { user, setUser } = useAuth();
  const [name, setName] = useState(user.name || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function save(e) {
    e.preventDefault();
    setMessage(''); setError('');
    try {
      const r = await api.put('/auth/profile', { name, currentPassword, newPassword });
      setUser({ ...user, ...r.data });
      setCurrentPassword(''); setNewPassword('');
      setMessage('Зміни збережено');
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <form onSubmit={save} className="form">
      <h2>Мій профіль</h2>
      <p className="muted">Email: {user.email}</p>
      <label>Ім’я<input value={name} onChange={(e) => setName(e.target.value)} /></label>
      <h3>Зміна пароля</h3>
      <label>Чинний пароль<input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} /></label>
      <label>Новий пароль (щонайменше 8 символів)<input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} /></label>
      {message && <p className="success">{message}</p>}
      {error && <p className="error">{error}</p>}
      <button className="btn">Зберегти</button>
    </form>
  );
}

function History() {
  const [rows, setRows] = useState(null);
  const [details, setDetails] = useState(null);

  useEffect(() => { api.get('/calculations').then((r) => setRows(r.data)); }, []);

  async function exportCsv() {
    const r = await api.get('/calculations/export.csv', { responseType: 'blob' });
    const url = URL.createObjectURL(r.data);
    const a = document.createElement('a');
    a.href = url; a.download = 'history.csv'; a.click();
    URL.revokeObjectURL(url);
  }

  async function open(id) {
    const r = await api.get(`/calculations/${id}`);
    setDetails(r.data);
  }

  if (!rows) return <p className="muted">Завантаження…</p>;
  return (
    <>
      <div className="row-between">
        <h2>Історія розрахунків</h2>
        <button className="btn btn-light" disabled={!rows.length} onClick={exportCsv}>Експорт у CSV</button>
      </div>
      {rows.length === 0 && <p className="muted">У вас поки немає збережених розрахунків.</p>}
      {rows.length > 0 && (
        <table className="table">
          <thead><tr><th>Дата</th><th>Товарів</th><th>Найвигідніша мережа</th><th>Сума кошика</th><th>Економія</th><th></th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{formatDate(r.created_at)}</td>
                <td>{r.items_count}</td>
                <td>{r.best_store || '–'}</td>
                <td>{formatPrice(r.best_total)}</td>
                <td className="green">{r.savings > 0 ? formatPrice(r.savings) : '–'}</td>
                <td><button className="link" onClick={() => open(r.id)}>Деталі</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {details && (
        <div className="details">
          <h3>Розрахунок від {formatDate(details.created_at)}</h3>
          <p>{details.items.map((i) => `${i.name} × ${i.quantity}`).join('; ')}</p>
          <ul>
            {details.results.map((r) => (
              <li key={r.store}>
                {r.store}: {r.missing_count === details.items.length ? 'жодного товару' : formatPrice(r.total)}
                {r.missing_count > 0 && r.missing_count < details.items.length ? ` (немає товарів: ${r.missing_count})` : ''}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function Favorites() {
  const [items, setItems] = useState(null);
  useEffect(() => { api.get('/favorites').then((r) => setItems(r.data)); }, []);

  async function remove(id) {
    await api.delete(`/favorites/${id}`);
    setItems(items.filter((i) => i.id !== id));
  }

  if (!items) return <p className="muted">Завантаження…</p>;
  return (
    <>
      <h2>Відстежувані товари</h2>
      {items.length === 0 && <p className="muted">Список порожній. Позначте товар «☆ Відстежувати» на його сторінці.</p>}
      <table className="table">
        <tbody>
          {items.map((i) => (
            <tr key={i.id}>
              <td><Link to={`/product/${i.id}`}>{i.name}</Link></td>
              <td>від {formatPrice(i.min_price)}</td>
              <td><button className="link danger" onClick={() => remove(i.id)}>Прибрати</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
