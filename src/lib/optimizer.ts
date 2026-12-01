export type Offer = { id: string; bankId: number; category: string; percentage: number; notes: string; name: string; selected: boolean; suggestedCategory?: string; photoId?: string };

const normalized = (value: string) => value.trim().toLocaleLowerCase('ru').replace(/ё/g, 'е');

export function appendUniqueOffers(existing: Offer[], incoming: Offer[]): Offer[] {
  const keys = new Set(existing.map(o => `${o.bankId}|${normalized(o.category)}|${o.percentage}`));
  return [...existing, ...incoming.filter(o => {
    const key = `${o.bankId}|${normalized(o.category)}|${o.percentage}`;
    if (keys.has(key)) return false;
    keys.add(key);
    return true;
  })];
}

function categoryKey(offer: Offer): string {
  const text = normalized(`${offer.category} ${offer.name}`);
  if (/на все|все покупк|all purchases/.test(text)) {
    // A base rate above 1% is useful in addition to another bank's base rate.
    return offer.percentage > 1 ? `all:${offer.bankId}` : 'all';
  }
  if (/каршер/.test(text) && /такси|taxi/.test(text)) return 'carshare+taxi';
  if (/каршер|прокат авто/.test(text)) return 'carshare';
  if (/такси|taxi/.test(text)) return 'taxi';
  if (/поезд|железнодорож|ж\/д|электрич/.test(text)) return 'train';
  if (/азс|топлив|заправ|бензин|fuel/.test(text)) return 'fuel';
  if (/супермаркет|продукт|продовольств|grocery/.test(text) && !/достав|delivery/.test(text)) return 'supermarket';
  if (/аптек|pharma/.test(text)) return 'pharmacy';
  if (/городск.*транспорт|общественн.*транспорт|метро|автобус/.test(text)) return 'transport';
  if (/ресторан|кафе|фастфуд|фаст-фуд|питани/.test(text)) return 'restaurant';
  // Named delivery services remain separate from one another.
  if (/достав|delivery/.test(text)) return `delivery:${normalized(offer.category)}`;
  if (/дом|ремонт|мебел|бытов.*услуг/.test(text)) return 'home';
  if (/питом|живот|зоомаг|вет\s*клиник/.test(text)) return 'pets';
  if (/одежд|обув|шопинг|шоппинг|duty free/.test(text)) return 'shopping';
  if (/кино|театр|развлеч|досуг|искусств|музе/.test(text)) return 'entertainment';
  return normalized(offer.category);
}

function coverageBonus(key: string): number {
  if (key === 'all' || key.startsWith('all:')) return 980_000;
  if (key === 'train') return 900_000;
  if (key === 'fuel') return 850_000;
  if (key === 'supermarket') return 820_000;
  if (key === 'taxi' || key === 'carshare+taxi') return 790_000;
  if (key === 'pharmacy') return 770_000;
  if (key === 'carshare') return 750_000;
  if (key === 'transport') return 730_000;
  if (key === 'restaurant') return 710_000;
  if (key.startsWith('delivery:')) return 660_000;
  if (key === 'home' || key === 'pets') return 520_000;
  if (key === 'shopping') return 400_000;
  if (key === 'entertainment') return 150_000;
  return 300_000;
}

function isTBank(name: string | undefined): boolean {
  return /^(t.?bank|т.?банк|тинькофф)/i.test(name?.trim() ?? '');
}

function isBaseRate(offer: Offer): boolean {
  return categoryKey(offer) === 'all' || categoryKey(offer).startsWith('all:');
}

function offerValue(offer: Offer): number {
  const text = normalized(`${offer.category} ${offer.name}`);
  // A generic petrol-station category wins an equal-rate tie, while a higher
  // Yandex Fuel / T-Bank City rate still wins on percentage.
  const genericFuelTieBreak = categoryKey(offer) === 'fuel' && /(^|\s)(азс|заправки)(\s|$)/.test(text)
    && !/яндекс|yandex|в городе/.test(text) ? 1 : 0;
  return Math.round(offer.percentage * 100) + genericFuelTieBreak;
}

// Weighted useful-category coverage, then maximum cashback, respecting bank
// capacities. Successive shortest augmenting paths allow earlier choices to
// be reassigned when another bank is a better home for the same category.
export function optimize(
  offers: Offer[],
  limits: Record<number, number>,
  bankNames: Record<number, string> = {},
): Set<string> {
  const selected = new Set<string>();
  const remaining = { ...limits };
  const mandatory = offers
    .filter(o => isTBank(bankNames[o.bankId]) && isBaseRate(o))
    .sort((a, b) => b.percentage - a.percentage)[0];
  if (mandatory && (remaining[mandatory.bankId] ?? 0) > 0) {
    selected.add(mandatory.id);
    remaining[mandatory.bankId]--;
  }

  const bestFuel = offers
    .filter(o => !selected.has(o.id) && categoryKey(o) === 'fuel' && (remaining[o.bankId] ?? 0) > 0)
    .sort((a, b) => offerValue(b) - offerValue(a))[0];
  if (bestFuel) {
    selected.add(bestFuel.id);
    remaining[bestFuel.bankId]--;
  }

  const coveredByForced = new Set(offers.filter(o => selected.has(o.id)).map(categoryKey));
  const candidates = offers.filter(o => !selected.has(o.id) && !coveredByForced.has(categoryKey(o)) && (remaining[o.bankId] ?? 0) > 0);
  const banks = [...new Set(candidates.map(o => o.bankId))];
  const cats = [...new Set(candidates.map(categoryKey))];
  type Edge = { to: number; rev: number; cap: number; cost: number; offer?: string };
  const source = 0, catStart = 1, bankStart = catStart + cats.length, sink = bankStart + banks.length;
  const graph: Edge[][] = Array.from({ length: sink + 1 }, () => []);
  const add = (from: number, to: number, cap: number, cost: number, offer?: string) => {
    graph[from].push({ to, rev: graph[to].length, cap, cost, offer });
    graph[to].push({ to: from, rev: graph[from].length - 1, cap: 0, cost: -cost });
  };
  cats.forEach((cat, i) => add(source, catStart + i, 1, -coverageBonus(cat)));
  banks.forEach((b, i) => add(bankStart + i, sink, Math.max(0, remaining[b] ?? 0), 0));
  candidates.forEach(o => add(catStart + cats.indexOf(categoryKey(o)), bankStart + banks.indexOf(o.bankId), 1, -offerValue(o), o.id));
  while (true) {
    const dist = Array(graph.length).fill(Infinity), prev: [number, number][] = [];
    dist[source] = 0;
    for (let k = 0; k < graph.length - 1; k++) {
      let changed = false;
      graph.forEach((edges, u) => edges.forEach((e, i) => { if (e.cap && dist[u] + e.cost < dist[e.to]) { dist[e.to] = dist[u] + e.cost; prev[e.to] = [u, i]; changed = true; } }));
      if (!changed) break;
    }
    if (!Number.isFinite(dist[sink]) || dist[sink] >= 0) break;
    for (let v = sink; v !== source;) { const [u, i] = prev[v]; const e = graph[u][i]; e.cap--; graph[v][e.rev].cap++; v = u; }
  }
  graph.flat().filter(e => e.offer && e.cap === 0).forEach(e => selected.add(e.offer!));
  return selected;
}
