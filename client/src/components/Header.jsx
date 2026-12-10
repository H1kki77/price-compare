// шапка сайту з навігацією
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { initials } from '../utils';

export default function Header() {
  const { user, cartCount } = useAuth();
  const promo = new URLSearchParams(useLocation().search).get('promo') === '1';
  const toTop = () => window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  return (
    <header className="header">
      <Link to="/" className="logo" onClick={toTop}>
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor"
          strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 4h2l2.4 11.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.2L21 8H6.2" />
          <circle cx="9.5" cy="20" r="1.3" fill="currentColor" stroke="none" />
          <circle cx="17" cy="20" r="1.3" fill="currentColor" stroke="none" />
        </svg>
        SmartCart
      </Link>
      <nav className="nav">
        <NavLink to="/" end className={({ isActive }) => (isActive && !promo ? 'active' : '')}>Головна</NavLink>
        <NavLink to="/?promo=1" className={() => (promo ? 'active' : '')}>Акції</NavLink>
        {user && <NavLink to="/cart">Кошик ({cartCount})</NavLink>}
      </nav>
      {user ? (
        <Link to="/profile" className="user">
          <span className="avatar">{initials(user.name || user.email)}</span>
          {user.name || user.email}
        </Link>
      ) : (
        <Link to="/login" className="btn btn-small">Увійти</Link>
      )}
    </header>
  );
}
