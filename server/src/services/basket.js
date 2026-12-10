// розрахунок вартості кошика в кожній мережі
export function calculateBasket(items, prices, stores) {
  const results = stores.map((store) => {
    let total = 0;
    const missing = [];
    const lines = [];
    for (const item of items) {
      const offers = prices.filter((p) => p.productId === item.productId && p.storeId === store.id);
      if (!offers.length) {
        missing.push(item.name);
        lines.push({ productId: item.productId, price: null, sum: null });
        continue;
      }
      const price = Math.min(...offers.map((o) => o.price));
      const sum = +(price * item.quantity).toFixed(2);
      total += sum;
      lines.push({ productId: item.productId, price, sum });
    }
    return { storeId: store.id, store: store.name, total: +total.toFixed(2), missingCount: missing.length, missing, lines };
  });

  // спочатку мережі з усіма товарами, далі – дешевші
  results.sort((a, b) => a.missingCount - b.missingCount || a.total - b.total);

  // найкраща ціна – лише серед мереж, де є весь кошик
  const complete = results.filter((r) => r.missingCount === 0);
  const best = complete[0] || null;
  const savings = complete.length >= 2 ? +(complete[complete.length - 1].total - complete[0].total).toFixed(2) : 0;

  return { results, best, savings };
}
