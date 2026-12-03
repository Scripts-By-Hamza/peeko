import { useEffect, useRef, useState } from "react";
import { Copy, Delete, History, Trash2 } from "lucide-react";
import { evaluate, fmtResult, tryEvaluate } from "../lib/calc";
import { useStored } from "../lib/storage";
import { Card, IconButton } from "../components/ui";

interface Entry {
  expr: string;
  result: string;
}

const KEYS: [label: string, insert: string, kind?: "op" | "fn" | "eq"][] = [
  ["C", "clear", "fn"], ["(", "("], [")", ")"], ["÷", "÷", "op"],
  ["7", "7"], ["8", "8"], ["9", "9"], ["×", "×", "op"],
  ["4", "4"], ["5", "5"], ["6", "6"], ["−", "−", "op"],
  ["1", "1"], ["2", "2"], ["3", "3"], ["+", "+", "op"],
  ["%", "%"], ["0", "0"], [".", "."], ["=", "eq", "eq"],
];

export default function Calculator() {
  const [expr, setExpr] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useStored<Entry[]>("nb.calc", []);
  const [copied, setCopied] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const preview = tryEvaluate(expr);

  useEffect(() => input.current?.focus(), []);

  const run = () => {
    if (!expr.trim()) return;
    try {
      const r = fmtResult(evaluate(expr));
      setHistory((h) => [{ expr, result: r }, ...h].slice(0, 10));
      setExpr(r.replace(/,/g, ""));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    }
  };

  const press = (k: string) => {
    setError(null);
    if (k === "clear") setExpr("");
    else if (k === "eq") run();
    else setExpr((x) => x + k);
    input.current?.focus();
  };

  const copyResult = async () => {
    const text = (preview ?? expr).replace(/,/g, "");
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1000);
  };

  return (
    <div className="grid h-full grid-cols-[1fr_210px] gap-3">
      <Card className="flex flex-col">
        <div className="rounded-xl px-3 py-2" style={{ background: "var(--card)" }}>
          <input
            ref={input}
            value={expr}
            onChange={(e) => {
              setExpr(e.target.value.replace(/[^\d.+\-*/^%()×÷−\s]/g, ""));
              setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === "=") {
                e.preventDefault();
                run();
              }
            }}
            placeholder="Type or tap: 12*8+4"
            className="w-full bg-transparent text-right text-[24px] font-semibold tabular outline-none"
            spellCheck={false}
          />
          <div className="flex h-5 items-center justify-between text-[13px] tabular">
            <button type="button" onClick={copyResult} className="flex items-center gap-1" style={{ color: "var(--muted)" }} title="Copy result">
              <Copy size={12} /> {copied ? "Copied" : ""}
            </button>
            <span style={{ color: error ? "var(--red)" : "var(--muted)" }}>{error ?? (preview ? `= ${preview}` : "")}</span>
          </div>
        </div>
        <div className="mt-3 grid flex-1 grid-cols-4 gap-1.5">
          {KEYS.map(([label, ins, kind]) => (
            <button
              key={label}
              type="button"
              onClick={() => press(ins)}
              className="rounded-xl text-[17px] font-medium transition-colors active:scale-[0.97]"
              style={{
                background: kind === "eq" ? "var(--blue)" : kind === "op" ? "var(--card-2)" : "var(--card)",
                color: kind === "eq" ? "#fff" : kind === "op" ? "var(--blue)" : kind === "fn" ? "var(--red)" : "var(--text)",
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="mt-1.5 flex justify-end">
          <IconButton title="Backspace" onClick={() => setExpr((x) => x.slice(0, -1))}>
            <Delete size={15} />
          </IconButton>
        </div>
      </Card>

      <Card
        className="flex min-h-0 flex-col"
        title={<><History size={12} /> History</>}
        right={history.length ? <IconButton title="Clear history" onClick={() => setHistory([])}><Trash2 size={12} /></IconButton> : undefined}
      >
        {history.length === 0 ? (
          <div className="text-[12px]" style={{ color: "var(--muted)" }}>Press Enter to calculate. Results show here.</div>
        ) : (
          <ul className="scroll -mr-1.5 min-h-0 flex-1 pr-1.5">
            {history.map((h, k) => (
              <li key={k}>
                <button
                  type="button"
                  onClick={() => {
                    setExpr(h.result.replace(/,/g, ""));
                    input.current?.focus();
                  }}
                  className="w-full rounded-lg px-2 py-1.5 text-right transition-colors hover:bg-[var(--card-2)]"
                  title="Use this result"
                >
                  <div className="truncate text-[11px] tabular" style={{ color: "var(--muted)" }}>{h.expr}</div>
                  <div className="text-[14px] font-semibold tabular">{h.result}</div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
