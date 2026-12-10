// картка товару в результатах пошуку
import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api';
import { useAuth } from '../AuthContext';
import { formatPrice, formatPack, unitBase } from '../utils';

export default function ProductCard({ product }) {
  const { user, refreshCart } = useAuth();
  const navigate = useNavigate();
  const top = product.offers.slice(0, 2);
  const base = product.pack && unitBase(product.pack.qty, product.pack.unit);

  const [inCart, setInCart] = useState(0);
  const timer = useRef();

  async function addToCart() {
    if (!user) { navigate('/login'); return; }
    const res = await api.post('/cart', { productId: product.id, quantity: 1 });
    refreshCart();
    const item = res.data.find((i) => i.product_id === product.id);
    setInCart(Number(item?.quantity) || 1);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setInCart(0), 1500);
  }

  return (
    <div className="card product-card">
      <Link to={`/product/${product.id}`} className="product-photo">
        {product.image ? <img src={product.image} alt={product.name} loading="lazy" onError={(e) => { e.currentTarget.hidden = true; }} /> : <span>Фото</span>}
        {product.maxDiscount > 0 && <span className="badge">−{product.maxDiscount}%</span>}
      </Link>
      <Link to={`/product/${product.id}`} className="product-name">{product.name}</Link>
      <div className="muted small">
        {formatPack(product.pack)}
        {product.pack && base && top[0] && ` · ${formatPrice((top[0].price / product.pack.qty) * base.factor)}/${base.label}`}
      </div>
      <div className="offers">
        {top.map((o, i) => (
          <div key={o.store_id} className={i === 0 ? 'offer best' : 'offer'}>
            <span>{o.store}</span>
            <span>{formatPrice(o.price)}</span>
          </div>
        ))}
        {product.offers.length > 2 && <div className="muted small">ще в {product.offers.length - 2} {product.offers.length === 3 ? 'мережі' : 'мережах'}</div>}
      </div>
      <button className={inCart ? 'btn btn-added' : 'btn'} onClick={addToCart}>{inCart ? `У кошику ${inCart} шт. ✓` : 'У кошик'}</button>
    </div>
  );
}
