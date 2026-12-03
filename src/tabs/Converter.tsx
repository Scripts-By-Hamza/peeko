import { ArrowLeftRight, RefreshCw, Star } from "lucide-react";
import { CURRENCIES, currencyName, useRates } from "../lib/currency";
import { useStored } from "../lib/storage";
import { fmtNumber } from "../lib/format";
import { Card, IconButton } from "../components/ui";

interface State {
  from: string;
  to: string;
  amount: string;
  favs: string[];
}

const ALSO = ["USD", "EUR", "GBP", "AED", "SAR", "PKR"];

export default function Converter() {
  const [s, setS] = useStored<State>("nb.currency", { from: "USD", to: "PKR", amount: "1", favs: ["USD:PKR", "AED:PKR", "GBP:PKR"] });
  const { rates, error, loading, convert, refresh } = useRates();
  const amount = Number(s.amount.replace(/,/g, "")) || 0;
  const result = convert(amount, s.from, s.to);
  const rate = convert(1, s.from, s.to);
  const pair = `${s.from}:${s.to}`;
  const isFav = s.favs.includes(pair);

  const set = (patch: Partial<State>) => setS((cur) => ({ ...cur, ...patch }));

  return (
    <div className="grid h-full grid-cols-[1.4fr_1fr] gap-3">
      <Card className="flex flex-col">
        <div className="flex items-center gap-2">
          <CurrencySelect value={s.from} onChange={(v) => set({ from: v })} />
          <IconButton title="Swap" onClick={() => set({ from: s.to, to: s.from })}>
            <ArrowLeftRight size={15} />
          </IconButton>
          <CurrencySelect value={s.to} onChange={(v) => set({ to: v })} />
          <IconButton title={isFav ? "Remove favourite" : "Save as favourite"} active={isFav} onClick={() => set({ favs: isFav ? s.favs.filter((f) => f !== pair) : [...s.favs, pair].slice(-8) })}>
            <Star size={14} fill={isFav ? "currentColor" : "none"} />
          </IconButton>
        </div>

        <label className="mt-4 block text-[11px]" style={{ color: "var(--muted)" }}>
          Amount in {currencyName(s.from)}
        </label>
        <input
          autoFocus
          inputMode="decimal"
          value={s.amount}
          onChange={(e) => set({ amount: e.target.value.replace(/[^\d.,]/g, "") })}
          className="field mt-1 w-full text-[22px] font-semibold tabular"
        />

        <div className="mt-4 text-[11px]" style={{ color: "var(--muted)" }}>
          {currencyName(s.to)}
        </div>
        <div className="text-[32px] leading-tight font-semibold break-all tabular">
          {result == null ? "–" : fmtNumber(result, result < 1 ? 6 : 2)}
          <span className="ml-2 text-[18px] font-medium" style={{ color: "var(--muted)" }}>{s.to}</span>
        </div>
        <div className="mt-1 text-[12px] tabular" style={{ color: "var(--muted)" }}>
          {rate != null && `1 ${s.from} = ${fmtNumber(rate, rate < 1 ? 6 : 4)} ${s.to}`}
        </div>

        <div className="mt-auto flex items-center justify-between pt-3 text-[11px]" style={{ color: error ? "var(--amber)" : "var(--faint)" }}>
          <span>
            {error ?? (rates ? `Rates from ${new Date(rates.updated * 1000).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" })} (ExchangeRate-API)` : "Loading rates…")}
          </span>
          <IconButton title="Refresh rates" onClick={refresh}>
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
          </IconButton>
        </div>
      </Card>

      <div className="flex min-h-0 flex-col gap-3">
        <Card title="Favourites">
          {s.favs.length === 0 ? (
            <div className="text-[12px]" style={{ color: "var(--muted)" }}>Tap the star to save a pair.</div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {s.favs.map((f) => {
                const [a, b] = f.split(":");
                const r = convert(1, a, b);
                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() => set({ from: a, to: b })}
                    className="rounded-xl px-2.5 py-1.5 text-left text-[11.5px] transition-colors hover:bg-[var(--card-2)]"
                    style={{ background: f === pair ? "var(--card-2)" : "var(--card)" }}
                  >
                    <div className="font-medium">{a} → {b}</div>
                    <div className="tabular" style={{ color: "var(--muted)" }}>{r != null ? fmtNumber(r, r < 1 ? 5 : 2) : "–"}</div>
                  </button>
                );
              })}
            </div>
          )}
        </Card>
        <Card className="min-h-0 flex-1" title={`${fmtNumber(amount)} ${s.from} is also`}>
          <ul className="scroll text-[12.5px] tabular">
            {ALSO.filter((c) => c !== s.from && c !== s.to).map((c) => {
              const v = convert(amount, s.from, c);
              return (
                <li key={c} className="flex justify-between border-b py-1.5" style={{ borderColor: "var(--line)" }}>
                  <span>{c} <span style={{ color: "var(--faint)" }}>· {currencyName(c)}</span></span>
                  <span>{v != null ? fmtNumber(v, 2) : "–"}</span>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </div>
  );
}

function CurrencySelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className="field min-w-0 flex-1 py-1.5 text-[13px]">
      {CURRENCIES.map(([code, name]) => (
        <option key={code} value={code}>
          {code} · {name}
        </option>
      ))}
    </select>
  );
}
