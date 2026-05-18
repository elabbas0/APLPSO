export const TURKEY_TIME_ZONE = "Europe/Istanbul";

export function parseApiDate(value) {
  if (!value) return new Date(NaN);
  const raw = String(value);
  return new Date(/z|[+-]\d{2}:\d{2}$/i.test(raw) ? raw : `${raw}Z`);
}

export function formatTurkishDateTime(value, language = "en", options = {}) {
  const locale = language === "tr" ? "tr-TR" : "en-GB";
  return new Intl.DateTimeFormat(locale, {
    timeZone: TURKEY_TIME_ZONE,
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    ...options,
  }).format(parseApiDate(value));
}

export function formatTurkishDate(value, language = "en", options = {}) {
  const locale = language === "tr" ? "tr-TR" : "en-GB";
  return new Intl.DateTimeFormat(locale, {
    timeZone: TURKEY_TIME_ZONE,
    day: "2-digit",
    month: "short",
    ...options,
  }).format(parseApiDate(value));
}

export function getTurkishTimestamp(value, language = "en") {
  const locale = language === "tr" ? "tr-TR" : "en-GB";
  const date = parseApiDate(value);

  return {
    day: new Intl.DateTimeFormat(locale, {
      timeZone: TURKEY_TIME_ZONE,
      weekday: "short",
      day: "2-digit",
      month: "short",
    }).format(date),
    time: new Intl.DateTimeFormat(locale, {
      timeZone: TURKEY_TIME_ZONE,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(date),
  };
}

export function toTurkishInputValue(value) {
  const date = parseApiDate(value);
  if (Number.isNaN(date.getTime())) return "";

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TURKEY_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const lookup = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${lookup.year}-${lookup.month}-${lookup.day}T${lookup.hour}:${lookup.minute}`;
}

export function turkishInputToUtcIso(value) {
  const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
  if (!match) return parseApiDate(value).toISOString();

  const [, year, month, day, hour, minute] = match.map(Number);
  // Turkey has stayed UTC+03 year-round for modern APL fixture dates.
  return new Date(Date.UTC(year, month - 1, day, hour - 3, minute)).toISOString();
}
