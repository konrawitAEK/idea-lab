// Run history (localStorage) + CSV/JSON export. All wrapped so it never throws.

const KEY = "idealab.runs.v1";

export function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

export function saveRun(entry) {
  try {
    const history = loadHistory();
    history.unshift(entry);
    localStorage.setItem(KEY, JSON.stringify(history.slice(0, 50)));
  } catch {
    /* storage unavailable (private window) — ignore */
  }
  return entry;
}

export function clearHistory() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

export function download(filename, text, type = "text/plain") {
  const blob = new Blob([text], { type: `${type};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function resultsToCsv(results) {
  const header = ["id", "name", "age", "segment", "mindset", "monthlyBudget", "maxSingle", "status", "code", "score", "reason"];
  const rows = results.map(({ persona: p, result: r }) =>
    [p.id, p.name, p.age, p.segment, p.mindset, p.monthlyBudget, p.maxSingle, r.status, r.code, r.score, r.reason]
      .map((v) => `"${String(v).replace(/"/g, '""')}"`)
      .join(","),
  );
  return [header.join(","), ...rows].join("\n");
}
