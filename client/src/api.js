// HTTP-клієнт для запитів до API
import axios from 'axios';

const api = axios.create({ baseURL: '/api' });

// токен додається до кожного запиту
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export function errorText(err) {
  return err.response?.data?.error || 'Не вдалося виконати запит. Перевірте з’єднання.';
}

export default api;
