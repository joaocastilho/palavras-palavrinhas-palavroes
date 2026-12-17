// Location-agnostic calendar date formatting using Temporal.PlainDate
// Prevents time-zone drift for ISO calendar dates (YYYY-MM-DD)

interface PlainDateLike {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  toLocaleString(locales?: string | string[], options?: Intl.DateTimeFormatOptions): string;
  equals(other: PlainDateLike): boolean;
}

interface TemporalLike {
  PlainDate: {
    from(item: string): PlainDateLike;
    compare(one: PlainDateLike, two: PlainDateLike): number;
  };
}

function getTemporal(): TemporalLike {
  return (globalThis as unknown as { Temporal: TemporalLike }).Temporal;
}

/**
 * Ensures globalThis.Temporal is available, loading temporal-polyfill
 * only in browsers without native Temporal support.
 */
export async function ensureTemporal(): Promise<void> {
  if (typeof (globalThis as unknown as { Temporal?: unknown }).Temporal === "undefined") {
    const mod = await import("temporal-polyfill");
    (globalThis as unknown as { Temporal: unknown }).Temporal = mod.Temporal;
    if (mod.toTemporalInstant && !("toTemporalInstant" in Date.prototype)) {
      (Date.prototype as unknown as { toTemporalInstant: unknown }).toTemporalInstant =
        mod.toTemporalInstant;
    }
  }
}

export function formatLongDate(isoDate: string): string {
  const plainDate = getTemporal().PlainDate.from(isoDate);
  return plainDate.toLocaleString("pt-PT", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function formatShortDate(isoDate: string): string {
  const plainDate = getTemporal().PlainDate.from(isoDate);
  return plainDate.toLocaleString("pt-PT", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function comparePlainDates(aIso: string, bIso: string): number {
  const { PlainDate } = getTemporal();
  return PlainDate.compare(PlainDate.from(aIso), PlainDate.from(bIso));
}
