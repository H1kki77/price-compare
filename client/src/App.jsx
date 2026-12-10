// маршрути сторінок застосунку
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './AuthContext';
import Header from './components/Header';
import LoginPage from './pages/LoginPage';
import HomePage from './pages/HomePage';
import ProductPage from './pages/ProductPage';
import CartPage from './pages/CartPage';
import ProfilePage from './pages/ProfilePage';

function Private({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <p className="center muted">Завантаження…</p>;
  return user ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <>
      <Header />
      <main>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/product/:id" element={<ProductPage />} />
          <Route path="/cart" element={<Private><CartPage /></Private>} />
          <Route path="/profile" element={<Private><ProfilePage /></Private>} />
          <Route path="*" element={<p className="center muted">Сторінку не знайдено</p>} />
        </Routes>
      </main>
    </>
  );
}
