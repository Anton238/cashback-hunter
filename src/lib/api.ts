import { API_BASE } from './constants';

const isDev = import.meta.env.DEV;
const devLog = (msg: string, data?: Record<string, unknown>) => {
  if (isDev) console.log('[api]', msg, data ?? '');
};

if (isDev && typeof API_BASE !== 'undefined') {
  devLog('API_BASE', { API_BASE });
}

export interface Bank {
  id: number;
  name: string;
  updated_at: string | null;
  selection_limit: number;
}

export interface Category {
  id: number;
  name: string;
}

export interface CashbackEntry {
  id: number;
  bank_id: number;
  category_id: number;
  percentage: number;
  month: number;
  year: number;
  photo_local_key: string | null;
  created_at: string;
  bank_name: string;
  category_name: string;
  notes: string;
  offer_name: string;
}

export interface CategorySummary {
  category_id: number;
  category_name: string;
  max_percentage: number;
  bank_name: string;
  bank_id: number;
  entries: CashbackEntry[];
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE}${path}`;
  devLog('request', { path, url });
  let res: Response;
  try { res = await fetch(url, {
    ...init,
    credentials: 'include',
    signal: init?.signal ?? AbortSignal.timeout(path === '/recognize' ? 90000 : 15000),
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  }); } catch (error) {
    if ((error as Error).name === 'TimeoutError' || (error as Error).name === 'AbortError') throw new Error('Сервер не отвечает. Проверь подключение и повтори.');
    throw new Error('Не удалось связаться с сервером. Проверь подключение и повтори.');
  }
  devLog('response', { path, status: res.status, ok: res.ok });
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('cashback:locked'));
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error((err as { error: string }).error ?? res.statusText);
  }
  const text = await res.text();
  try {
    return JSON.parse(text) as T;
  } catch (e) {
    if (isDev) console.warn('[api] parse error', path, String(e), text.slice(0, 80));
    throw e;
  }
}

// Banks
export const apiBanks = {
  list: () => request<Bank[]>('/banks'),
  create: (name: string) => request<Bank>('/banks', { method: 'POST', body: JSON.stringify({ name }) }),
  update: (id: number, data: Partial<Bank>) => request<Bank>(`/banks/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id: number) => request<{ success: boolean }>(`/banks/${id}`, { method: 'DELETE' }),
};

// Categories
export const apiCategories = {
  list: () => request<Category[]>('/categories'),
  create: (name: string) => request<Category>('/categories', { method: 'POST', body: JSON.stringify({ name }) }),
  update: (id: number, name: string) => request<Category>(`/categories/${id}`, { method: 'PUT', body: JSON.stringify({ name }) }),
  delete: (id: number) => request<{ success: boolean }>(`/categories/${id}`, { method: 'DELETE' }),
};

export interface CategorySynonym {
  id: number;
  category_id: number;
  category_name: string;
  synonym: string;
}

export const apiSynonyms = {
  list: () => request<CategorySynonym[]>('/synonyms'),
  add: (category_id: number, synonym: string) =>
    request<CategorySynonym>('/synonyms', { method: 'POST', body: JSON.stringify({ category_id, synonym }) }),
  delete: (id: number) => request<{ success: boolean }>(`/synonyms/${id}`, { method: 'DELETE' }),
};

// Cashback
export const apiCashback = {
  list: (month: number, year: number) =>
    request<CashbackEntry[]>(`/cashback?month=${month}&year=${year}`),
  byCategory: (categoryId: number, month: number, year: number) =>
    request<{ id: number; percentage: number; bank_id: number; bank_name: string; photo_local_key: string | null }[]>(
      `/cashback/by-category/${categoryId}?month=${month}&year=${year}`
    ),
  create: (data: {
    bank_id: number;
    category_id: number;
    percentage: number;
    month: number;
    year: number;
    photo_local_key?: string;
    notes?: string;
    offer_name?: string;
  }) => request<CashbackEntry>('/cashback', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: number, percentage: number, photo_local_key?: string) =>
    request<CashbackEntry>(`/cashback/${id}`, { method: 'PUT', body: JSON.stringify({ percentage, photo_local_key }) }),
  delete: (id: number) =>
    request<{ success: boolean; categoryDeleted: boolean }>(`/cashback/${id}`, { method: 'DELETE' }),
};

export const apiHealth = {
  check: () => request<{ ok: boolean }>('/health'),
};

// Push
export const apiPush = {
  getVapidKey: () => request<{ key: string }>('/push/vapid-public-key'),
  subscribe: (sub: PushSubscriptionJSON) =>
    request<{ success: boolean }>('/push/subscribe', { method: 'POST', body: JSON.stringify(sub) }),
  unsubscribe: (endpoint: string) =>
    request<{ success: boolean }>('/push/subscribe', { method: 'DELETE', body: JSON.stringify({ endpoint }) }),
  scheduleToday: () => request<{ reminder: boolean }>('/push/schedule/today'),
  schedule: () => request<{ day: number }[]>('/push/schedule'),
  test: (endpoint: string) =>
    request<{ success: boolean }>('/push/test', { method: 'POST', body: JSON.stringify({ endpoint }) }),
};

// Группировка кэшбэков по категориям
export function groupByCategory(entries: CashbackEntry[]): CategorySummary[] {
  const map = new Map<number, CategorySummary>();

  for (const entry of entries) {
    const existing = map.get(entry.category_id);
    if (!existing) {
      map.set(entry.category_id, {
        category_id: entry.category_id,
        category_name: entry.category_name,
        max_percentage: entry.percentage,
        bank_name: entry.bank_name,
        bank_id: entry.bank_id,
        entries: [entry],
      });
    } else {
      existing.entries.push(entry);
      if (entry.percentage > existing.max_percentage) {
        existing.max_percentage = entry.percentage;
        existing.bank_name = entry.bank_name;
        existing.bank_id = entry.bank_id;
      }
    }
  }

  return Array.from(map.values()).sort((a, b) =>
    b.max_percentage - a.max_percentage
  );
}

export const recognize = (image: string, bankId?: number) => request<{ bankId: number | null; suggestedBankId: number | null; items: { name: string; category: string; percentage: number; notes: string }[] }>('/recognize', { method: 'POST', body: JSON.stringify({ image, bankId }) });

export const saveCorrection = (bankId: number, categoryId: number, offerName: string) => request<{ success: boolean }>('/category-corrections', { method: 'POST', body: JSON.stringify({ bankId, categoryId, offerName }) });

export type DisplaySettings = { bankIds: number[]; categoryIds: number[] };
export const apiDisplaySettings = {
  get: () => request<DisplaySettings>('/display-settings'),
  update: (settings: DisplaySettings) => request<DisplaySettings>('/display-settings', { method: 'PUT', body: JSON.stringify(settings) }),
};

export const apiAuth = {
  session: () => request<{ authenticated: boolean }>('/auth/session'),
  login: (password: string) => request<{ authenticated: boolean }>('/auth/login', { method: 'POST', body: JSON.stringify({ password }) }),
  logout: () => request<{ ok: boolean }>('/auth/logout', { method: 'POST' }),
};
