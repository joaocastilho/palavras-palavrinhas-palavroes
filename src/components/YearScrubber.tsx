import { For, Show, createSignal, onCleanup, onMount, type Component } from "solid-js";

export interface ScrubberYearItem {
  year: number;
  count: number;
}

interface YearScrubberProps {
  years: readonly ScrubberYearItem[];
  onSelectYear: (year: number, index: number, instant?: boolean) => void;
  onScrubStart?: () => void;
}

export const YearScrubber: Component<YearScrubberProps> = (props) => {
  let trackRef: HTMLDivElement | undefined;

  const [activeYear, setActiveYear] = createSignal<number | null>(null);
  const [hoveredYear, setHoveredYear] = createSignal<number | null>(null);
  const [isScrubbing, setIsScrubbing] = createSignal(false);
  const [isScrolledPastHeader, setIsScrolledPastHeader] = createSignal(false);
  const [thumbPct, setThumbPct] = createSignal(0);
  const [pillPct, setPillPct] = createSignal(0);

  let rafId = 0;

  const getSectionTops = (): { year: number; top: number }[] => {
    const sections = Array.from(document.querySelectorAll<HTMLElement>("[data-year-section]"));
    return sections.map((el) => ({
      year: Number(el.dataset.yearSection),
      top: el.getBoundingClientRect().top + window.scrollY - 24,
    }));
  };

  const updateFromScroll = () => {
    rafId = 0;
    const list = props.years;
    if (list.length === 0) return;

    const scrollY = window.scrollY;
    if (!isScrubbing()) {
      setIsScrolledPastHeader(scrollY > 180);
    }

    const tops = getSectionTops();
    if (tops.length === 0) return;

    const anchorY = scrollY + Math.min(220, window.innerHeight * 0.25);
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);

    // Determine active year and piecewise-linear thumb position between year stops
    let activeIdx = 0;
    for (let i = 0; i < tops.length; i++) {
      if (tops[i].top <= anchorY) {
        activeIdx = i;
      } else {
        break;
      }
    }

    const nearBottom = scrollY >= maxScroll - 16;
    if (nearBottom) {
      activeIdx = tops.length - 1;
    }

    setActiveYear(tops[activeIdx].year);

    if (!isScrubbing()) {
      const denom = Math.max(1, tops.length - 1);
      if (nearBottom || tops.length === 1) {
        setThumbPct(nearBottom ? 100 : 0);
      } else if (scrollY <= tops[0].top) {
        setThumbPct(0);
      } else {
        // Interpolate smoothly between consecutive year stop anchors
        let segIdx = 0;
        for (let i = 0; i < tops.length - 1; i++) {
          if (scrollY >= tops[i].top) segIdx = i;
        }
        const startY = tops[segIdx].top;
        const endY =
          segIdx < tops.length - 1 ? tops[segIdx + 1].top : maxScroll;
        const span = Math.max(1, endY - startY);
        const frac = Math.min(1, Math.max(0, (scrollY - startY) / span));
        const pct = ((segIdx + frac) / denom) * 100;
        setThumbPct(Math.min(100, Math.max(0, pct)));
      }
    }
  };

  const scheduleScrollSync = () => {
    if (isScrubbing() || rafId !== 0) return;
    rafId = requestAnimationFrame(updateFromScroll);
  };

  onMount(() => {
    updateFromScroll();
    window.addEventListener("scroll", scheduleScrollSync, { passive: true });
    window.addEventListener("resize", scheduleScrollSync, { passive: true });
    onCleanup(() => {
      if (rafId !== 0) cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", scheduleScrollSync);
      window.removeEventListener("resize", scheduleScrollSync);
    });
  });

  const ratioFromClientY = (clientY: number): number => {
    if (!trackRef) return 0;
    const rect = trackRef.getBoundingClientRect();
    if (rect.height <= 0) return 0;
    return Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
  };

  const scrubToClientY = (clientY: number, isDragMove: boolean) => {
    const list = props.years;
    if (list.length === 0) return;

    const ratio = ratioFromClientY(clientY);
    const pct = ratio * 100;
    setThumbPct(pct);
    setPillPct(pct);

    const denom = Math.max(1, list.length - 1);
    const exactIndex = ratio * denom;
    const nearestIdx = Math.min(list.length - 1, Math.max(0, Math.round(exactIndex)));
    const targetYear = list[nearestIdx].year;

    setActiveYear(targetYear);
    setHoveredYear(targetYear);

    const tops = getSectionTops();
    if (tops.length === list.length && isDragMove) {
      // Smooth continuous scroll interpolated between consecutive year anchors
      const lowerIdx = Math.min(list.length - 1, Math.floor(exactIndex));
      const upperIdx = Math.min(list.length - 1, lowerIdx + 1);
      const frac = exactIndex - lowerIdx;
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

      let targetScrollY: number;
      if (lowerIdx === upperIdx) {
        targetScrollY = Math.min(maxScroll, Math.max(0, tops[lowerIdx].top));
      } else {
        targetScrollY = tops[lowerIdx].top + (tops[upperIdx].top - tops[lowerIdx].top) * frac;
      }
      window.scrollTo({ top: Math.max(0, Math.min(maxScroll, targetScrollY)), behavior: "auto" });
    } else {
      props.onSelectYear(targetYear, nearestIdx, isDragMove);
    }
  };

  const handlePointerDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.preventDefault();
    trackRef?.setPointerCapture(e.pointerId);
    props.onScrubStart?.();
    setIsScrubbing(true);

    // If user clicked directly on a year stop button (not dragging the thumb), snap to that stop
    const stopBtn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>(
      "[data-scrubber-index]"
    );
    if (stopBtn) {
      const idx = Number(stopBtn.dataset.scrubberIndex);
      const item = props.years[idx];
      if (item) {
        const pct = (idx / Math.max(1, props.years.length - 1)) * 100;
        setThumbPct(pct);
        setPillPct(pct);
        setActiveYear(item.year);
        setHoveredYear(item.year);
        props.onSelectYear(item.year, idx, e.pointerType !== "mouse");
        return;
      }
    }

    scrubToClientY(e.clientY, true);
  };

  const handlePointerMove = (e: PointerEvent) => {
    if (!isScrubbing()) return;
    scrubToClientY(e.clientY, true);
  };

  const handlePointerEnd = (e: PointerEvent) => {
    if (!isScrubbing()) return;
    if (trackRef?.hasPointerCapture(e.pointerId)) {
      trackRef.releasePointerCapture(e.pointerId);
    }
    setIsScrubbing(false);
    setHoveredYear(null);
    scheduleScrollSync();
  };

  const currentYear = () => {
    const a = activeYear();
    if (a !== null && props.years.some((item) => item.year === a)) return a;
    return props.years[0]?.year ?? null;
  };

  const pillItem = () => {
    const y = hoveredYear();
    if (y === null) return null;
    return props.years.find((item) => item.year === y) ?? null;
  };

  return (
    <Show when={props.years.length > 1}>
      <nav
        class="year-scrubber"
        classList={{
          "is-scrubbing": isScrubbing(),
          "is-expanded": isScrolledPastHeader(),
        }}
        aria-label="Navegação rápida por ano"
      >
        <div
          ref={trackRef}
          class="year-scrubber-track"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          onMouseLeave={() => {
            if (!isScrubbing()) setHoveredYear(null);
          }}
        >
          {/* Full-height vertical rail + active progress line */}
          <span class="year-scrubber-rail" aria-hidden="true">
            <span
              class="year-scrubber-rail-fill"
              style={{ height: `${thumbPct()}%` }}
            />
          </span>

          {/* Year stops evenly spaced along the full vertical rail */}
          <For each={props.years}>
            {(item, idx) => {
              const isActive = () => currentYear() === item.year;
              const isHovered = () => hoveredYear() === item.year;
              const stopPct = () =>
                (idx() / Math.max(1, props.years.length - 1)) * 100;

              return (
                <button
                  type="button"
                  class="year-scrubber-stop"
                  classList={{ "is-active": isActive(), "is-hovered": isHovered() }}
                  data-scrubber-index={idx()}
                  aria-label={`Ir para ${item.year} (${item.count} ${item.count === 1 ? "palavra" : "palavras"})`}
                  aria-current={isActive() ? "true" : undefined}
                  onMouseEnter={() => {
                    if (isScrubbing()) return;
                    setPillPct(stopPct());
                    setHoveredYear(item.year);
                  }}
                  onFocus={() => {
                    setPillPct(stopPct());
                    setHoveredYear(item.year);
                  }}
                  onBlur={() => {
                    if (!isScrubbing()) setHoveredYear(null);
                  }}
                  onClick={(e) => {
                    if (e.detail === 0) {
                      setActiveYear(item.year);
                      setThumbPct(stopPct());
                      props.onSelectYear(item.year, idx(), false);
                    }
                  }}
                >
                  <span class="year-scrubber-label">{item.year}</span>
                  <span class="year-scrubber-tick" aria-hidden="true" />
                </button>
              );
            }}
          </For>

          {/* Draggable scrubbing marker (thumb handle) */}
          <div
            class="year-scrubber-thumb"
            style={{ top: `${thumbPct()}%` }}
            role="slider"
            tabindex="0"
            aria-label="Arrastar para navegar pelos anos"
            aria-orientation="vertical"
            aria-valuemin={props.years[props.years.length - 1]?.year}
            aria-valuemax={props.years[0]?.year}
            aria-valuenow={currentYear() ?? props.years[0]?.year}
            aria-valuetext={`${currentYear() ?? ""}`}
            onKeyDown={(e) => {
              const curIdx = props.years.findIndex((y) => y.year === currentYear());
              if (e.key === "ArrowDown" && curIdx < props.years.length - 1) {
                e.preventDefault();
                const next = curIdx + 1;
                props.onScrubStart?.();
                setActiveYear(props.years[next].year);
                setThumbPct((next / Math.max(1, props.years.length - 1)) * 100);
                props.onSelectYear(props.years[next].year, next, false);
              } else if (e.key === "ArrowUp" && curIdx > 0) {
                e.preventDefault();
                const prev = curIdx - 1;
                props.onScrubStart?.();
                setActiveYear(props.years[prev].year);
                setThumbPct((prev / Math.max(1, props.years.length - 1)) * 100);
                props.onSelectYear(props.years[prev].year, prev, false);
              }
            }}
          >
            <svg
              width="12"
              height="16"
              viewBox="0 0 12 16"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <polyline points="3 5.5 6 2.5 9 5.5" />
              <polyline points="3 10.5 6 13.5 9 10.5" />
            </svg>
          </div>

          {/* Floating Google Photos-style year indicator pill */}
          <Show when={pillItem()}>
            {(info) => (
              <div
                class="year-scrubber-pill"
                style={{ top: `${pillPct()}%` }}
                aria-hidden="true"
              >
                <strong class="year-scrubber-pill-year">{info().year}</strong>
                <span class="year-scrubber-pill-count">
                  {info().count} {info().count === 1 ? "palavra" : "palavras"}
                </span>
              </div>
            )}
          </Show>
        </div>
      </nav>
    </Show>
  );
};
