export type RecognizedItem = Record<string, unknown> & {
  name?: unknown;
  category?: unknown;
  percentage?: unknown;
  notes?: unknown;
};

const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';
const normalized = (value: string) => value.toLocaleLowerCase('ru').replace(/ё/g, 'е');

export function canonicalCategory(item: RecognizedItem): string | undefined {
  const name = normalized(text(item.name));
  const category = normalized(text(item.category));
  const both = `${name} ${category}`;

  if (/бытов.*услуг/.test(both)) return 'Бытовые услуги';
  if (/питом|живот|зоомаг|вет\s*клиник/.test(both)) return 'Питомцы';
  if (/duty\s*free/.test(both)) return 'Duty Free';
  if (/сувенир/.test(both)) return 'Сувениры';
  if (/^жкх$/.test(name)) return 'ЖКХ';
  if (/отдых.*путешеств/.test(both)) return 'Отдых и путешествия';
  if (/дикси\s+достав/.test(both)) return 'Дикси Доставка';
  if (/перекресток\s+достав/.test(both)) return 'Перекрёсток Доставка';
  if (/поезд|железнодорож|ж\/д|электрич/.test(both)) return /т[-\s]?путешеств/.test(both)
    ? 'Поезда в Т-Путешествиях'
    : 'Железнодорожные билеты';
  // The visible offer name is authoritative for mutually exclusive scopes;
  // a mistaken model category must not broaden “Каршеринг” into taxi or back.
  if (/каршер/.test(name) && /такси|taxi/.test(name)) return 'Каршеринг и такси';
  if (/каршер/.test(name)) return 'Каршеринг';
  if (/такси|taxi/.test(name)) return 'Такси';
  if (/каршер/.test(category) && /такси|taxi/.test(category)) return 'Каршеринг и такси';
  if (/каршер/.test(category)) return 'Каршеринг';
  if (/такси|taxi/.test(category)) return 'Такси';
  if (/яндекс.*(топлив|заправ)|yandex fuel/.test(both)) return 'Яндекс Заправки';
  if (/топлив.*в городе/.test(both)) return 'Топливо в городе';
  if (/^(заправки|азс)$/.test(name) || /^(заправки|азс)$/.test(category)) return 'АЗС';
  if (/дом.*(ремонт|гигиен)/.test(both)) return 'Дом и ремонт';
  if (/ювелирн.*издели/.test(both)) return 'Ювелирные изделия';
  return text(item.category) || undefined;
}

export function normalizeRecognizedItems(
  items: unknown[],
  corrections: Map<string, string>,
): RecognizedItem[] {
  return items.slice(0, 100).flatMap((value): RecognizedItem[] => {
    if (!value || typeof value !== 'object') return [];
    const item = value as RecognizedItem;
    const name = text(item.name);
    const key = normalized(name);
    const rawPercentage = typeof item.percentage === 'string'
      ? Number(item.percentage.replace('%', '').replace(',', '.').trim())
      : Number(item.percentage);
    // Discounts such as “−50% delivery” are not cashback offers.
    if (!name || !Number.isFinite(rawPercentage) || rawPercentage < 0 || rawPercentage > 100) return [];
    const category = corrections.get(key) ?? canonicalCategory(item);
    if (!category) return [];
    return [{
      ...item,
      name,
      category,
      percentage: rawPercentage,
      notes: text(item.notes),
    }];
  });
}
