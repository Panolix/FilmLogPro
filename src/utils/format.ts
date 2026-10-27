export function formatMoney(value: number, lang: "en" | "de"): string {
  return new Intl.NumberFormat(lang === "de" ? "de-DE" : "en-GB", {
    style: "currency",
    currency: "EUR",
  }).format(value);
}
