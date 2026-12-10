// головна сторінка: пошук, фільтри, сортування і результати
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api, { errorText } from '../api';
import ProductCard from '../components/ProductCard';

const FORBIDDEN = /[<>{}$;\\]/;

export default function HomePage() {
  const [params, setParams] = useSearchParams();
  const [text, setText] = useState(params.get('q') || '');
  const [suggestions, setSuggestions] = useState([]);
  const [stores, setStores] = useState([]);
  const [categories, setCategories] = useState([]);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [inputError, setInputError] = useState('');

  const q = params.get('q') || '';
  useEffect(() => { setText(q); }, [q]);

  useEffect(() => {
    api.get('/stores').then((r) => setStores(r.data));
    api.get('/categories').then((r) => setCategories(r.data));
  }, []);

  useEffect(() => {
    setError('');
    api.get('/products', { params: Object.fromEntries(params) })
      .then((r) => setData(r.data))
      .catch((err) => setError(errorText(err)));
  }, [params]);

  const [typing, setTyping] = useState(false);
  useEffect(() => {
    if (!typing || text.trim().length < 2) { setSuggestions([]); return undefined; }
    // затримка, щоб не слати запит на кожну літеру
    const timer = setTimeout(() => {
      api.get('/products/suggest', { params: { q: text } }).then((r) => setSuggestions(r.data));
    }, 300);
    return () => clearTimeout(timer);
  }, [text, typing]);

  function update(changes) {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    if (!('page' in changes)) next.delete('page');
    setParams(next);
  }

  function submit(e) {
    e.preventDefault();
    if (!text.trim()) { setInputError('Поле не може бути порожнім'); return; }
    if (FORBIDDEN.test(text)) { setInputError('Запит містить недопустимі символи'); return; }
    setInputError('');
    setSuggestions([]);
    setTyping(false);
    update({ q: text.trim() });
  }

  const selectedStores = (params.get('stores') || '').split(',').filter(Boolean);
  function toggleStore(id) {
    const s = String(id);
    const next = selectedStores.includes(s) ? selectedStores.filter((x) => x !== s) : [...selectedStores, s];
    update({ stores: next.join(',') });
  }

  return (
    <>
      <section className="hero">
        <h1>Де сьогодні дешевше?</h1>
        <p className="hero-sub">Ціни АТБ, Сільпо, Novus і Ашану в одному пошуку. Оновлюються щодня.</p>
        <form className="search" onSubmit={submit}>
          <input value={text} onChange={(e) => { setText(e.target.value); setTyping(true); }} placeholder="Наприклад, молоко 2,5%"
            onBlur={() => setSuggestions([])} onKeyDown={(e) => { if (e.key === 'Escape') setSuggestions([]); }} />
          <button className="btn btn-dark">Пошук</button>
          {suggestions.length > 0 && (
            <ul className="suggestions">
              {suggestions.map((s) => (
                <li key={s.id} onMouseDown={(e) => { e.preventDefault(); setText(s.name); setTyping(false); setSuggestions([]); update({ q: s.name }); }}>{s.name}</li>
              ))}
            </ul>
          )}
        </form>
        {inputError && <p className="hero-error">{inputError}</p>}
      </section>

      <div className="container">
        <div className="filters card">
          <select value={params.get('category') || ''} onChange={(e) => update({ category: e.target.value })}>
            <option value="">Усі категорії</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <div className="store-filter">
            {stores.map((s) => (
              <label key={s.id}>
                <input type="checkbox" checked={selectedStores.includes(String(s.id))} onChange={() => toggleStore(s.id)} /> {s.name}
              </label>
            ))}
          </div>
          <input type="number" min="0" placeholder="Ціна від" value={params.get('minPrice') || ''}
            onChange={(e) => update({ minPrice: e.target.value })} />
          <input type="number" min="0" placeholder="до" value={params.get('maxPrice') || ''}
            onChange={(e) => update({ maxPrice: e.target.value })} />
          <label>
            <input type="checkbox" checked={params.get('promo') === '1'} onChange={(e) => update({ promo: e.target.checked ? '1' : '' })} /> Лише акції
          </label>
          <select value={params.get('sort') || ''} onChange={(e) => update({ sort: e.target.value })}>
            <option value="">За релевантністю</option>
            <option value="price">Спочатку дешевші</option>
            <option value="name">За назвою</option>
            <option value="discount">За розміром знижки</option>
          </select>
        </div>

        {error && <p className="error">{error}</p>}
        {data && data.items.length === 0 && (
          <p className="center muted">
            Товар не знайдено.{' '}
            <button className="link" onClick={() => setParams(params.get('q') ? { q: params.get('q') } : {})}>Скинути фільтри</button>
          </p>
        )}
        {data && data.items.length > 0 && <p className="muted">Знайдено товарів: {data.total}</p>}

        <div className="grid">
          {data?.items.map((p) => <ProductCard key={p.id} product={p} />)}
        </div>

        {data && data.pages > 1 && (
          <div className="pagination">
            <button className="btn btn-light" disabled={data.page <= 1} onClick={() => update({ page: String(data.page - 1) })}>← Назад</button>
            <span>Сторінка {data.page} з {data.pages}</span>
            <button className="btn btn-light" disabled={data.page >= data.pages} onClick={() => update({ page: String(data.page + 1) })}>Далі →</button>
          </div>
        )}
      </div>
    </>
  );
}
