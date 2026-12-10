// сторінка товару: ціни в мережах і графік історії
import { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { LineChart, Line, XAxis, YAxis, Tooltip, Legend, CartesianGrid, ResponsiveContainer } from 'recharts';
import api, { errorText } from '../api';
import { useAuth } from '../AuthContext';
import { formatPrice, formatPack, formatDate, unitBase } from '../utils';

const COLORS = { 'АТБ': '#e53935', 'Сільпо': '#fb8c00', 'Novus': '#43a047', 'Ашан': '#1e88e5' };
const PERIODS = [7, 30, 90];

export default function ProductPage() {
  const { id } = useParams();
  const { user, refreshCart } = useAuth();
  const navigate = useNavigate();
  const [product, setProduct] = useState(null);
  const [history, setHistory] = useState([]);
  const [days, setDays] = useState(30);
  const [isFavorite, setIsFavorite] = useState(false);
  const [error, setError] = useState('');
  const [added, setAdded] = useState(0);

  useEffect(() => {
    api.get(`/products/${id}`).then((r) => setProduct(r.data)).catch((err) => setError(errorText(err)));
    if (user) api.get('/favorites').then((r) => setIsFavorite(r.data.some((f) => f.id === Number(id))));
  }, [id, user]);

  useEffect(() => {
    if (user) api.get(`/products/${id}/history`, { params: { days } }).then((r) => setHistory(r.data));
  }, [id, user, days]);

  if (error) return <p className="center error">{error}</p>;
  if (!product) return <p className="center muted">Завантаження…</p>;

  const available = product.offers.filter((o) => o.is_available);
  const minPrice = Math.min(...available.map((o) => o.price));
  const minUnit = Math.min(...available.filter((o) => o.unit_price).map((o) => o.unit_price));
  const base = unitBase(product.pack_qty, product.pack_unit);

  async function addToCart() {
    if (!user) { navigate('/login'); return; }
    const res = await api.post('/cart', { productId: product.id, quantity: 1 });
    refreshCart();
    const item = res.data.find((i) => i.product_id === product.id);
    setAdded(Number(item?.quantity) || 1);
  }

  async function toggleFavorite() {
    if (isFavorite) await api.delete(`/favorites/${product.id}`);
    else await api.post(`/favorites/${product.id}`);
    setIsFavorite(!isFavorite);
  }

  const chartData = [];
  history.forEach((h) => {
    const date = formatDate(h.recorded_at);
    let point = chartData.find((p) => p.date === date);
    if (!point) { point = { date }; chartData.push(point); }
    point[h.store] = h.price;
  });
  if (chartData.length) {
    const today = formatDate(new Date());
    let last = chartData.find((p) => p.date === today);
    if (!last) { last = { date: today }; chartData.push(last); }
    available.forEach((o) => { last[o.store] = o.price; });
  }
  const chartStores = [...new Set([...history.map((h) => h.store), ...available.map((o) => o.store)])];
  // ціна діє до наступної зміни, тому переносимо її на наступні дати
  chartData.forEach((p, i) => chartStores.forEach((s) => { if (i && p[s] == null) p[s] = chartData[i - 1][s]; }));

  return (
    <div className="container">
      <p><Link to="/">← До пошуку</Link></p>
      <div className="card product-page">
        <div className="product-photo big">
          {product.image_url ? <img src={product.image_url} alt={product.name} onError={(e) => { e.currentTarget.hidden = true; }} /> : <span>Фото</span>}
        </div>
        <div>
          <h2>{product.name}</h2>
          <p className="muted">
            {[product.category, product.brand, product.pack_qty && `фасування ${formatPack({ qty: product.pack_qty, unit: product.pack_unit })}`].filter(Boolean).join(' · ')}
          </p>
          <div className="actions">
            <button className={added ? 'btn btn-added' : 'btn'} onClick={addToCart}>{added ? `У кошику ${added} шт. ✓` : 'У кошик'}</button>
            {user && <button className="btn btn-light" onClick={toggleFavorite}>{isFavorite ? '★ Відстежується' : '☆ Відстежувати'}</button>}
          </div>
        </div>
      </div>

      <div className="card">
        <h3>Порівняння цін</h3>
        <table className="table">
          <thead>
            <tr><th>Супермаркет</th><th>Ціна</th><th>Без знижки</th>{base && <th>Ціна за {base.label}</th>}<th>Оновлено</th></tr>
          </thead>
          <tbody>
            {product.offers.map((o) => (
              <tr key={o.store_id} className={o.is_available && o.price === minPrice ? 'row-best' : ''}>
                <td>{o.url ? <a href={o.url} target="_blank" rel="noreferrer">{o.store}</a> : o.store}</td>
                {o.is_available ? (
                  <>
                    <td><b>{formatPrice(o.price)}</b></td>
                    <td className="muted">{o.old_price ? <s>{formatPrice(o.old_price)}</s> : '–'}</td>
                    {base && <td className={o.unit_price === minUnit ? 'green' : ''}>{o.unit_price ? formatPrice((o.price / product.pack_qty) * base.factor) : '–'}</td>}
                    <td className="muted">{formatDate(o.updated_at)}</td>
                  </>
                ) : (
                  <td colSpan={base ? 4 : 3} className="muted">немає в наявності</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card">
        <div className="history-head">
          <h3>Історія цін</h3>
          {user && (
            <div className="tabs">
              {PERIODS.map((d) => (
                <button key={d} className={days === d ? 'active' : ''} onClick={() => setDays(d)}>{d} днів</button>
              ))}
            </div>
          )}
        </div>
        {!user && <p className="muted"><Link to="/login">Увійдіть</Link>, щоб бачити графік зміни ціни.</p>}
        {user && chartData.length === 0 && <p className="muted">За цей період історії немає.</p>}
        {user && chartData.length > 0 && (
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" />
              <YAxis unit=" ₴" width={70} />
              <Tooltip formatter={(v) => formatPrice(v)} />
              <Legend />
              {chartStores.map((s) => <Line key={s} type="stepAfter" dataKey={s} stroke={COLORS[s] || '#555'} connectNulls dot isAnimationActive={false} />)}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
