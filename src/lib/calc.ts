// Small, safe calculator parser (no eval).
// Supports + - * / ^ ( ), decimals, unary minus and postfix % (percent).

export function evaluate(input: string): number {
  const s = input
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-")
    .replace(/,/g, "")
    .replace(/\s+/g, "");
  if (!s) throw new Error("Empty");
  let i = 0;
  const peek = () => s[i];

  function expr(): number {
    let v = term();
    while (peek() === "+" || peek() === "-") {
      const op = s[i++];
      const r = term();
      v = op === "+" ? v + r : v - r;
    }
    return v;
  }
  function term(): number {
    let v = power();
    while (peek() === "*" || peek() === "/") {
      const op = s[i++];
      const r = power();
      v = op === "*" ? v * r : v / r;
    }
    return v;
  }
  function power(): number {
    const base = unary();
    if (peek() === "^") {
      i++;
      return Math.pow(base, power());
    }
    return base;
  }
  function unary(): number {
    if (peek() === "-") {
      i++;
      return -unary();
    }
    if (peek() === "+") {
      i++;
      return unary();
    }
    return postfix();
  }
  function postfix(): number {
    let v = primary();
    while (peek() === "%") {
      i++;
      v = v / 100;
    }
    return v;
  }
  function primary(): number {
    if (peek() === "(") {
      i++;
      const v = expr();
      if (peek() === ")") i++; // allow a missing closing bracket at the end
      else if (i < s.length) throw new Error("Missing )");
      return v;
    }
    const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i));
    if (!m) throw new Error("Bad input");
    i += m[0].length;
    return parseFloat(m[0]);
  }

  const v = expr();
  if (i < s.length) throw new Error("Bad input");
  if (!isFinite(v)) throw new Error("Can't divide by 0");
  return v;
}

export function fmtResult(v: number): string {
  const rounded = Number(v.toPrecision(12));
  if (Math.abs(rounded) >= 1e15 || (Math.abs(rounded) < 1e-9 && rounded !== 0)) return rounded.toExponential(6);
  return rounded.toLocaleString(undefined, { maximumFractionDigits: 10 });
}

/** Result preview while typing; null when the expression is incomplete. */
export function tryEvaluate(input: string): string | null {
  try {
    if (!/[+\-*/^%×÷−]/.test(input.replace(/^-/, ""))) return null;
    return fmtResult(evaluate(input));
  } catch {
    return null;
  }
}
