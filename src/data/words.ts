import rawCsv from "../../google-chat-words.csv?raw";

export type DescriptionSource = "priberam" | "calao";

export interface WordEntry {
  id: string;
  order: number;
  word: string;
  description: string;
  source: DescriptionSource | null;
  author: string;
  date: string;
  datetime: string;
  year: number;
  searchKey: string;
  scale: 1 | 2 | 3 | 4;
  italic: boolean;
}

function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r") {
      continue;
    } else if (ch === "\n") {
      row.push(field);
      field = "";
      if (row.length > 1 || row[0] !== "") {
        rows.push(row);
      }
      row = [];
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

function normalizeSearch(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function slugify(s: string): string {
  return (
    normalizeSearch(s)
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "palavra"
  );
}

function buildWordsFromCsv(csv: string): WordEntry[] {
  const rows = parseCsv(csv);
  if (rows.length <= 1) return [];

  const dataRows = rows.slice(1);
  const usedSlugs = new Map<string, number>();
  const entries: WordEntry[] = [];

  for (let i = 0; i < dataRows.length; i++) {
    const [
      rawWord = "",
      rawAuthor = "",
      rawDate = "",
      rawDatetime = "",
      rawDescription = "",
      rawSource = "",
    ] = dataRows[i];
    const word = rawWord.trim();
    if (!word) continue;

    const authorRaw = rawAuthor.trim() || "Anónimo";
    const author = authorRaw.toLowerCase() === "anonimo" ? "Anónimo" : authorRaw;
    const date = rawDate.trim();
    const datetime = rawDatetime.trim();
    const year = Number(date.slice(0, 4)) || 2020;
    const description = rawDescription.trim();
    const sourceNorm = rawSource.trim().toLowerCase();
    const source: DescriptionSource | null =
      sourceNorm === "priberam" || sourceNorm === "calao" ? sourceNorm : null;

    const baseSlug = slugify(word);
    const seenCount = usedSlugs.get(baseSlug) ?? 0;
    usedSlugs.set(baseSlug, seenCount + 1);
    const id = seenCount === 0 ? baseSlug : `${baseSlug}-${seenCount + 1}`;

    const len = word.length;
    const hash = Array.from(word).reduce((acc, ch, idx) => acc + ch.charCodeAt(0) * (idx + 7), 0);
    const italic = hash % 5 === 0;

    let scale: 1 | 2 | 3 | 4 = 2;
    if ((len >= 11 && len <= 22) || hash % 13 === 0) scale = 4;
    else if (len >= 8 || hash % 4 === 0) scale = 3;
    else if (len <= 4 && hash % 3 !== 0) scale = 1;

    entries.push({
      id,
      order: i + 1,
      word,
      description,
      source,
      author,
      date,
      datetime,
      year,
      searchKey: normalizeSearch(`${word} ${description} ${author}`),
      scale,
      italic,
    });
  }

  // Sort newest -> oldest for main browsing display
  entries.sort((a, b) => {
    const keyA = a.datetime || a.date;
    const keyB = b.datetime || b.date;
    const cmp = keyB.localeCompare(keyA);
    return cmp !== 0 ? cmp : b.order - a.order;
  });

  return entries;
}

export const WORDS: readonly WordEntry[] = buildWordsFromCsv(rawCsv);
