// кошик і розрахунок його вартості по мережах
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errorText } from '../api';
import { useAuth } from '../AuthContext';
import { formatPrice } from '../utils';

export default function CartPage() {
  const { setCartCount } = useAuth();
  const [cart, setCart] = useState([]);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/cart').then((r) => setCart(r.data));
  }, []);

  function applyCart(items) {
    setCart(items);
    setCartCount(items.length);
    setResult(null);
  }

  async function changeQuantity(productId, quantity) {
    if (quantity < 1) return;
    const r = await api.put(`/cart/${productId}`, { quantity });
    applyCart(r.data);
  }

  async function remove(productId) {
    const r = await api.delete(`/cart/${productId}`);
    applyCart(r.data);
  }

  async function calculate() {
    setError('');
    try {
      const r = await api.post('/cart/calculate');
      setResult(r.data);
    } catch (err) {
      setError(errorText(err));
    }
  }

  const linePrice = (store, productId) => store.lines.find((l) => l.productId === productId)?.price;
  const cheapest = (productId) => Math.min(...result.results.map((s) => linePrice(s, productId)).filter((p) => p != null));

  return (
    <div className="container cart-layout">
      <div className="card">
        <h2>Мій список покупок</h2>
        {cart.length === 0 && <p className="muted">Кошик порожній. <Link to="/">Знайдіть товари</Link> і додайте їх.</p>}
        {cart.map((item) => (
          <div key={item.product_id} className="cart-item">
            <div className="product-photo small">{item.image_url && <img src={item.image_url} alt="" onError={(e) => { e.currentTarget.hidden = true; }} />}</div>
            <div className="cart-info">
              <Link to={`/product/${item.product_id}`}>{item.name}</Link>
              {result ? (
                <div className="chips">
                  {result.results.map((s) => {
                    const price = linePrice(s, item.product_id);
                    const best = price === cheapest(item.product_id);
                    return (
                      <div key={s.storeId} className={`chip ${price == null ? 'chip-missing' : best ? 'chip-best' : ''}`}>
                        <small>{s.store}</small>
                        <b>{price != null ? formatPrice(price * item.quantity) : 'немає'}</b>
                        {price != null && <small className="muted">{formatPrice(price)}/од</small>}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="muted small">від {formatPrice(item.min_price)} за од.</div>
              )}
            </div>
            <div className="qty">
              <button onClick={() => changeQuantity(item.product_id, item.quantity - 1)}>−</button>
              <span>{item.quantity}</span>
              <button onClick={() => changeQuantity(item.product_id, item.quantity + 1)}>+</button>
            </div>
            <button className="remove" title="Видалити" onClick={() => remove(item.product_id)}>×</button>
          </div>
        ))}
      </div>

      <div className="card">
        <h2>Аналіз вартості кошика</h2>
        <p className="muted">Товарів у кошику: {cart.length}</p>
        {result && (
          <table className="table">
            <thead><tr><th>Супермаркет</th><th>Загальна сума</th></tr></thead>
            <tbody>
              {result.results.map((s) => (
                <tr key={s.storeId} className={s.storeId === result.best?.storeId ? 'row-best' : ''}>
                  <td>
                    {s.store}{s.storeId === result.best?.storeId && ' (найкраща ціна)'}
                    {s.missingCount > 0 && <div className="muted small">немає товарів: {s.missingCount}</div>}
                  </td>
                  <td>{s.missingCount === result.items.length ? '–' : formatPrice(s.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {result && !result.best && <p className="muted small">Жодна мережа не має всіх товарів кошика, тому найкращу ціну не визначено.</p>}
        {result && result.savings > 0 && <p className="success">Економія порівняно з найдорожчим варіантом: {formatPrice(result.savings)}</p>}
        {result && <p className="muted small">Розрахунок збережено в історії.</p>}
        {error && <p className="error">{error}</p>}
        <button className="btn" onClick={calculate} disabled={!cart.length}>Знайти дешевше</button>
      </div>
    </div>
  );
}
