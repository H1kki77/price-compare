// вхід і реєстрація
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { errorText } from '../api';
import { useAuth } from '../AuthContext';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginPage() {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ email: '', password: '', password2: '', name: '' });
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const { login } = useAuth();
  const navigate = useNavigate();

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const emailOk = EMAIL_RE.test(form.email);
  const passwordOk = form.password.length >= 8;
  const valid = mode === 'login'
    ? emailOk && form.password.length > 0
    : emailOk && passwordOk && form.password === form.password2;

  async function submit(e) {
    e.preventDefault();
    setError('');
    try {
      if (mode === 'register') {
        await api.post('/auth/register', { email: form.email, password: form.password, name: form.name });
        setMessage('Реєстрація успішна. Увійдіть у систему.');
        setMode('login');
        setForm({ ...form, password: '', password2: '' });
        return;
      }
      const res = await api.post('/auth/login', { email: form.email, password: form.password });
      login(res.data.token, res.data.user);
      navigate('/');
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <div className="auth-page">
      <form className="card auth-card" onSubmit={submit}>
        <h2>{mode === 'login' ? 'Вхід' : 'Реєстрація'}</h2>
        {message && <p className="success">{message}</p>}

        {mode === 'register' && (
          <label>Ім’я
            <input value={form.name} onChange={set('name')} placeholder="Владислав" />
          </label>
        )}
        <label>Email
          <input type="email" value={form.email} onChange={set('email')} placeholder="example@kpi.ua"
            className={form.email && !emailOk ? 'invalid' : ''} />
        </label>
        {form.email && !emailOk && <small className="error">Некоректна адреса пошти</small>}

        <label>Пароль
          <input type="password" value={form.password} onChange={set('password')}
            className={mode === 'register' && form.password && !passwordOk ? 'invalid' : ''} />
        </label>
        {mode === 'register' && form.password && !passwordOk && <small className="error">Щонайменше 8 символів</small>}

        {mode === 'register' && (
          <>
            <label>Повторіть пароль
              <input type="password" value={form.password2} onChange={set('password2')}
                className={form.password2 && form.password2 !== form.password ? 'invalid' : ''} />
            </label>
            {form.password2 && form.password2 !== form.password && <small className="error">Паролі не збігаються</small>}
          </>
        )}

        {error && <p className="error">{error}</p>}
        <button className="btn" disabled={!valid}>{mode === 'login' ? 'Увійти' : 'Зареєструватися'}</button>

        <p className="muted center">
          {mode === 'login' ? 'Немає акаунту? ' : 'Вже є акаунт? '}
          <button type="button" className="link" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); setMessage(''); }}>
            {mode === 'login' ? 'Зареєструватися' : 'Увійти'}
          </button>
        </p>
      </form>
    </div>
  );
}
