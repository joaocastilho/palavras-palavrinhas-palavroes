export interface AuthorProfile {
  fullName: string;
  shortName: string;
  color: string;
}

export const MAIN_AUTHORS: readonly AuthorProfile[] = [
  { fullName: "Debora Abranches", shortName: "Debora", color: "#B88CF2" },
  { fullName: "João Castilho", shortName: "João", color: "#F4C15D" },
  { fullName: "Laura Ferreira", shortName: "Laura", color: "#6BA8F7" },
  { fullName: "Marisa Fernandes", shortName: "Marisa", color: "#57C496" },
  { fullName: "Sérgio Martins", shortName: "Sérgio", color: "#E86F51" },
  { fullName: "Anónimo", shortName: "Anónimo", color: "#7E8596" },
] as const;

export const AUTHOR_COLORS: Record<string, string> = {
  "João Castilho": "#F4C15D",
  "Sérgio Martins": "#E86F51",
  "Laura Ferreira": "#6BA8F7",
  "Marisa Fernandes": "#57C496",
  "Debora Abranches": "#B88CF2",
  "Anónimo": "#7E8596",
};

const FALLBACK_COLORS = ["#F4C15D", "#E86F51", "#6BA8F7", "#57C496", "#B88CF2", "#7E8596"];

export function getAuthorColor(author: string, idx = 0): string {
  return AUTHOR_COLORS[author] ?? FALLBACK_COLORS[idx % FALLBACK_COLORS.length];
}

export function getShortAuthorName(author: string): string {
  if (author === "Anónimo") return "Anónimo";
  return author.split(" ")[0] ?? author;
}
