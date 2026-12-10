# SmartCart – система порівняння цін продуктів у супермаркетах

Курсова робота з дисципліни «Компоненти програмної інженерії». Веб-застосунок збирає ціни з сайтів
мереж «АТБ», «Сільпо», «Novus», «Ашан», зводить однакові товари в одну картку і дозволяє порівняти
вартість кошика в кожній мережі.

## Структура

```
price-compare/
├── db/migrations/        SQL-міграції (схема БД, довідник мереж і категорій)
├── server/               Node.js + Express: REST API і модуль збору цін
│   ├── config/sources.json   перелік мереж і пошукових запитів для збору
│   ├── src/index.js          точка входу, маршрути, планувальник (щодня о 03:00)
│   ├── src/routes/           auth.js, products.js, user.js (кошик, обране, історія, CSV)
│   ├── src/services/basket.js алгоритм розрахунку вартості кошика
│   ├── src/scraper/          збір цін: адаптери мереж, нормалізація, зіставлення товарів
│   └── test/                 модульні тести (node --test)
└── client/               React (Vite): SPA з 5 екранами
    └── src/pages/            LoginPage, HomePage, ProductPage, CartPage, ProfilePage
```

## Запуск

Потрібно: Node.js 22+, PostgreSQL 14+ (з розширенням pg_trgm).

```bash
# 1. база даних
createdb price_compare
cd server
cp .env.example .env          # обов'язково вписати JWT_SECRET (див. нижче), за потреби змінити DATABASE_URL
npm install
npm run migrate               # створює таблиці

# 2. перше наповнення цінами (2–4 хв)
npm run scrape                # або лише деякі мережі: npm run scrape silpo novus

# 3. сервер API (порт 4000)
npm start

# 4. клієнт (в іншому терміналі, порт 5173)
cd ../client
npm install
npm run dev                   # відкрити http://localhost:5173
```

`JWT_SECRET` – випадковий рядок, без нього сервер не запускається:
`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
Інші змінні `.env`: `PORT`, `CLIENT_ORIGIN` (адреса клієнта для CORS), `SCRAPE_CRON` (розклад збору, типово `0 3 * * *`).

Тести: `cd server && npm test`.

Для перевірки достатньо зареєструвати користувача через форму «Зареєструватися».

## Основні маршрути API

| Метод | Шлях | Опис |
|---|---|---|
| POST | /api/auth/register, /api/auth/login | реєстрація, вхід (повертає JWT) |
| GET, PUT | /api/auth/me, /api/auth/profile | дані користувача, зміна імені чи пароля |
| GET | /api/stores, /api/categories, /api/health | довідники мереж і категорій, стан сервера |
| GET | /api/products?q=&category=&stores=&minPrice=&maxPrice=&promo=1&sort=&page= | пошук з фільтрами, сортуванням і пагінацією |
| GET | /api/products/suggest?q= | підказки під час введення |
| GET | /api/products/:id | картка товару, ціни в мережах, ціна за одиницю |
| GET | /api/products/:id/history | історія цін (авторизовані) |
| GET/POST/PUT/DELETE | /api/cart | кошик |
| POST | /api/cart/calculate | розрахунок вартості кошика по мережах (зберігається в історії) |
| GET/POST/DELETE | /api/favorites | відстежувані товари |
| GET | /api/calculations, /api/calculations/:id, /api/calculations/export.csv | історія розрахунків, деталі, експорт у CSV |

## Як працює збір цін

1. `config/sources.json` – мережі та пошукові запити (молоко, хліб, гречка…).
2. Для кожної мережі свій адаптер: АТБ – розбір HTML (Cheerio), Сільпо – JSON API сайту,
   Novus і Ашан – JSON API платформи zakaz.ua.
3. Назви й фасування нормалізуються (`normalize.js`), однакові товари різних мереж зводяться
   в одну картку (`matcher.js`): за штрихкодом EAN або за фасуванням, брендом і схожістю назв (pg_trgm).
4. Нова ціна пишеться в історію лише тоді, коли вона змінилась. Помилки записуються в `scrape_errors`
   і не зупиняють збір з інших мереж.
