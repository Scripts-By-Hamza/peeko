// Exchange rates from open.er-api.com (free, no key, daily updates, includes PKR).
// Saved locally so the converter keeps working offline.
import { useEffect, useState } from "react";

export const CURRENCIES: [code: string, name: string, flag: string][] = [
  ["PKR", "Pakistani Rupee", "🇵🇰"],
  ["USD", "US Dollar", "🇺🇸"],
  ["EUR", "Euro", "🇪🇺"],
  ["GBP", "British Pound", "🇬🇧"],
  ["AED", "UAE Dirham", "🇦🇪"],
  ["SAR", "Saudi Riyal", "🇸🇦"],
  ["QAR", "Qatari Riyal", "🇶🇦"],
  ["KWD", "Kuwaiti Dinar", "🇰🇼"],
  ["OMR", "Omani Rial", "🇴🇲"],
  ["BHD", "Bahraini Dinar", "🇧🇭"],
  ["INR", "Indian Rupee", "🇮🇳"],
  ["BDT", "Bangladeshi Taka", "🇧🇩"],
  ["LKR", "Sri Lankan Rupee", "🇱🇰"],
  ["AFN", "Afghan Afghani", "🇦🇫"],
  ["CNY", "Chinese Yuan", "🇨🇳"],
  ["JPY", "Japanese Yen", "🇯🇵"],
  ["KRW", "South Korean Won", "🇰🇷"],
  ["MYR", "Malaysian Ringgit", "🇲🇾"],
  ["SGD", "Singapore Dollar", "🇸🇬"],
  ["THB", "Thai Baht", "🇹🇭"],
  ["IDR", "Indonesian Rupiah", "🇮🇩"],
  ["TRY", "Turkish Lira", "🇹🇷"],
  ["CAD", "Canadian Dollar", "🇨🇦"],
  ["AUD", "Australian Dollar", "🇦🇺"],
  ["NZD", "New Zealand Dollar", "🇳🇿"],
  ["CHF", "Swiss Franc", "🇨🇭"],
  ["SEK", "Swedish Krona", "🇸🇪"],
  ["NOK", "Norwegian Krone", "🇳🇴"],
  ["ZAR", "South African Rand", "🇿🇦"],
  ["EGP", "Egyptian Pound", "🇪🇬"],
  ["RUB", "Russian Ruble", "🇷🇺"],
  ["BRL", "Brazilian Real", "🇧🇷"],
];

export const currencyName = (code: string) => CURRENCIES.find((c) => c[0] === code)?.[1] ?? code;
export const currencyFlag = (code: string) => CURRENCIES.find((c) => c[0] === code)?.[2] ?? "";

interface Rates {
  base: "USD";
  rates: Record<string, number>;
  /** unix seconds, from the provider */
  updated: number;
  fetchedAt: number;
}

const KEY = "nb.rates";
const MAX_AGE = 12 * 60 * 60 * 1000;

function readCache(): Rates | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null");
  } catch {
    return null;
  }
}

export function useRates() {
  const [rates, setRates] = useState<Rates | null>(readCache);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    const cached = readCache();
    if (nonce === 0 && cached && Date.now() - cached.fetchedAt < MAX_AGE) return;
    let dead = false;
    setLoading(true);
    fetch("https://open.er-api.com/v6/latest/USD")
      .then((r) => r.json())
      .then((j) => {
        if (dead) return;
        if (j.result !== "success") throw new Error("Rates unavailable");
        const r: Rates = { base: "USD", rates: j.rates, updated: j.time_last_update_unix, fetchedAt: Date.now() };
        localStorage.setItem(KEY, JSON.stringify(r));
        setRates(r);
        setError(null);
      })
      .catch(() => !dead && setError(cached ? "Offline: showing saved rates" : "Can't load rates (offline?)"))
      .finally(() => !dead && setLoading(false));
    return () => {
      dead = true;
    };
  }, [nonce]);

  const convert = (amount: number, from: string, to: string): number | null => {
    const a = rates?.rates[from];
    const b = rates?.rates[to];
    if (!a || !b) return null;
    return (amount / a) * b;
  };

  return { rates, error, loading, convert, refresh: () => setNonce((n) => n + 1) };
}
