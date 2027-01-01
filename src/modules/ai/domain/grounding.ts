/*
  AI raqam öylab topmasligi uchun nazorat: matndagi har son berilgan ma'lumotda bölishi shart.
*/

const DATE = /\b(\d{1,2})\.(\d{1,2})\.(\d{4})\b|\b(\d{4})-(\d{2})-(\d{2})\b/g;
/** "1 250,5" bitta son hisoblanadi. */
const NUMBER = /\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?/g;

const isoDay = (match: RegExpMatchArray) => {
  const [, d, m, y, isoY, isoM, isoD] = match;
  return isoY ? `${isoY}-${isoM}-${isoD}` : `${y}-${m?.padStart(2, "0")}-${d?.padStart(2, "0")}`;
};
const toNumber = (text: string) => Number(text.replace(/[ \u00a0\u202f]/g, "").replace(",", "."));

function listLengths(value: unknown): number[] {
  if (typeof value !== "object" || value === null) return [];
  const nested = Object.values(value).flatMap(listLengths);
  return Array.isArray(value) ? [value.length, ...nested] : nested;
}

/** Manbada yöq son va sanalarni qaytaradi. Bösh röyxat: matnga ishonsa böladi. */
export function unsupportedNumbers(text: string, facts: unknown): string[] {
  const source = JSON.stringify(facts);
  const days = new Set([...source.matchAll(DATE)].map(isoDay));
  const numbers = new Set((source.match(/\d+(?:\.\d+)?/g) ?? []).map(Number));
  // "Z-0012", "2027-01-05" kabi yozuvlarning bölaklari: model sanani "5-yanvar" deb yozishi mumkin.
  for (const part of source.match(/\d+/g) ?? []) numbers.add(Number(part));
  // "3 ta yuk kechikdi": röyxat uzunligi ham manbada bor son.
  for (const length of listLengths(facts)) numbers.add(length);

  const wrongDays = [...text.matchAll(DATE)]
    .filter((match) => !days.has(isoDay(match)))
    .map(([day]) => day);
  const wrongNumbers = (text.replace(DATE, " ").match(NUMBER) ?? []).filter(
    (number) => !numbers.has(toNumber(number)),
  );
  return [...wrongDays, ...wrongNumbers];
}

/** Loyiha imlosi: özbekcha matnda apostrofli harf örniga "ö" yoziladi. */
export const houseSpelling = (text: string) =>
  text.replace(/o['‘’ʻʼ`]/g, "ö").replace(/O['‘’ʻʼ`]/g, "Ö");
