// запити до сайтів мереж з паузою і повторною спробою
import axios from 'axios';

const client = axios.create({
  timeout: 20000,
  headers: {
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
    'Accept-Language': 'uk-UA,uk;q=0.9',
  },
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let delayMs = 800;
let lastRequest = 0;

export function setDelay(ms) { delayMs = ms; }

export async function get(url, options = {}) {
  // пауза між запитами, щоб не навантажувати сайти магазинів
  const wait = lastRequest + delayMs - Date.now();
  if (wait > 0) await sleep(wait);
  for (let attempt = 1; ; attempt++) {
    lastRequest = Date.now();
    try {
      const res = await client.get(url, options);
      return res.data;
    } catch (err) {
      const status = err.response?.status;
      // повторюємо один раз, якщо збій мережі, 5xx або 429
      const retryable = !status || status >= 500 || status === 429;
      if (attempt >= 2 || !retryable) {
        throw new Error(`HTTP ${status ?? err.code ?? 'помилка'}: ${url}`);
      }
      await sleep(delayMs * 3);
    }
  }
}
