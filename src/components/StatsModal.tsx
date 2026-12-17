import { For, Show, createEffect, createMemo, createSignal, onCleanup, onMount, type Component } from "solid-js";
import type { WordEntry } from "../data/words";
import { REPEAT_STATS } from "../data/repeats";
import { getAuthorColor, getShortAuthorName } from "../lib/authors";
import { formatLongDate } from "../lib/dates";
import { attachDialogFallbacks, closeTopLayerDialog } from "../lib/topLayer";

interface StatsModalProps {
  open: boolean;
  words: readonly WordEntry[];
  onClose: () => void;
  onJumpToWord: (word: WordEntry) => void;
  onFilterAuthor: (author: string, targetYear?: number) => void;
}

interface AuthorBreakdown {
  author: string;
  count: number;
  pct: number;
  color: string;
}

interface YearStat {
  year: number;
  total: number;
  filteredTotal: number;
  leader: AuthorBreakdown;
  segments: {
    author: string;
    count: number;
    color: string;
    yStart: number;
    yEnd: number;
  }[];
  breakdown: AuthorBreakdown[];
}

export const StatsModal: Component<StatsModalProps> = (props) => {
  let dialogRef: HTMLDialogElement | undefined;
  let titleRef: HTMLHeadingElement | undefined;

  const [selectedYear, setSelectedYear] = createSignal<number>(2020);
  const [focusedAuthor, setFocusedAuthor] = createSignal<string | null>(null);

  const wordByLower = createMemo(() => {
    const map = new Map<string, WordEntry>();
    for (const w of props.words) {
      map.set(w.word.toLowerCase(), w);
    }
    return map;
  });

  const stats = createMemo(() => {
    const list = props.words;
    const authorTotals = new Map<string, number>();
    const yearMap = new Map<number, Map<string, number>>();
    const dayCounts = new Map<string, number>();
    let longestWord: WordEntry | null = null;
    let totalChars = 0;

    for (const w of list) {
      authorTotals.set(w.author, (authorTotals.get(w.author) ?? 0) + 1);

      let ym = yearMap.get(w.year);
      if (!ym) {
        ym = new Map();
        yearMap.set(w.year, ym);
      }
      ym.set(w.author, (ym.get(w.author) ?? 0) + 1);

      if (w.date) {
        dayCounts.set(w.date, (dayCounts.get(w.date) ?? 0) + 1);
      }

      totalChars += w.word.length;
      if (!w.word.includes(" ") && (!longestWord || w.word.length > longestWord.word.length)) {
        longestWord = w;
      }
    }

    const authorsRanked: AuthorBreakdown[] = Array.from(authorTotals.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([author, count], idx) => ({
        author,
        count,
        pct: list.length > 0 ? Math.round((count / list.length) * 1000) / 10 : 0,
        color: getAuthorColor(author, idx),
      }));

    const authorOrder = authorsRanked.map((a) => a.author);
    const yearsAsc = Array.from(yearMap.keys()).sort((a, b) => a - b);

    const activeAuthor = focusedAuthor();

    const yearStats: YearStat[] = yearsAsc.map((year) => {
      const ym = yearMap.get(year)!;
      const total = Array.from(ym.values()).reduce((s, n) => s + n, 0);
      const breakdown: AuthorBreakdown[] = Array.from(ym.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([author, count]) => ({
          author,
          count,
          pct: total > 0 ? Math.round((count / total) * 100) : 0,
          color: getAuthorColor(author, authorOrder.indexOf(author)),
        }));

      let cursor = 0;
      const segments: YearStat["segments"] = [];
      for (const author of authorOrder) {
        const count = ym.get(author) ?? 0;
        if (count === 0) continue;
        if (activeAuthor && author !== activeAuthor) continue;
        segments.push({
          author,
          count,
          color: getAuthorColor(author, authorOrder.indexOf(author)),
          yStart: cursor,
          yEnd: cursor + count,
        });
        cursor += count;
      }

      return {
        year,
        total,
        filteredTotal: cursor,
        leader: breakdown[0],
        segments,
        breakdown,
      };
    });

    const maxYearValue = Math.max(
      1,
      ...yearStats.map((y) => (activeAuthor ? y.filteredTotal : y.total))
    );

    const peakYear = [...yearStats].sort((a, b) => b.total - a.total)[0];

    let busiestDay = { date: "", count: 0 };
    for (const [date, count] of dayCounts) {
      if (count > busiestDay.count) {
        busiestDay = { date, count };
      }
    }

    return {
      totalWords: list.length,
      totalYears: yearsAsc.length,
      firstYear: yearsAsc[0] ?? 2015,
      lastYear: yearsAsc[yearsAsc.length - 1] ?? 2026,
      authorsRanked,
      authorTotals,
      yearStats,
      yearStatsDesc: [...yearStats].reverse(),
      maxYearValue,
      peakYear,
      busiestDay,
      longestWord,
      avgLength: list.length > 0 ? (totalChars / list.length).toFixed(1) : "0",
    };
  });

  const activeYearStat = createMemo(() => {
    const ys = stats().yearStats;
    return ys.find((y) => y.year === selectedYear()) ?? stats().peakYear ?? ys[0];
  });

  const maxAuthorRepeats = Math.max(1, ...REPEAT_STATS.byAuthor.map((a) => a.repeats));

  // SVG chart geometry
  const chartW = 760;
  const chartH = 228;
  const padL = 12;
  const padR = 12;
  const padT = 28;
  const padB = 30;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const smoothCurvePath = createMemo(() => {
    const ys = stats().yearStats;
    if (ys.length < 2) return "";
    const maxV = stats().maxYearValue;
    const activeAuthor = focusedAuthor();
    const colW = plotW / ys.length;

    const pts = ys.map((y, idx) => {
      const val = activeAuthor ? y.filteredTotal : y.total;
      return {
        x: padL + idx * colW + colW / 2,
        y: padT + plotH - (val / maxV) * plotH,
      };
    });

    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = ((p0.x + p1.x) / 2).toFixed(1);
      d += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }
    return d;
  });

  onMount(() => {
    if (!dialogRef) return;
    const detachFallbacks = attachDialogFallbacks(dialogRef);

    const handleClose = () => {
      if (props.open) props.onClose();
    };

    dialogRef.addEventListener("close", handleClose);
    onCleanup(() => {
      detachFallbacks();
      dialogRef?.removeEventListener("close", handleClose);
    });
  });

  createEffect(() => {
    const open = props.open;
    if (!dialogRef) return;
    if (open && !dialogRef.open) {
      dialogRef.removeAttribute("data-closing");
      dialogRef.showModal();
      requestAnimationFrame(() => {
        titleRef?.focus({ preventScroll: true });
      });
    } else if (!open && dialogRef.open) {
      void closeTopLayerDialog(dialogRef);
    }
  });

  const toggleAuthor = (author: string) => {
    setFocusedAuthor((prev) => (prev === author ? null : author));
  };

  const drillToAuthor = (author: string, targetYear?: number) => {
    props.onClose();
    props.onFilterAuthor(author, targetYear);
  };

  const drillToWordText = (wordText: string) => {
    const entry = wordByLower().get(wordText.toLowerCase());
    if (!entry) return;
    props.onClose();
    props.onJumpToWord(entry);
  };

  return (
    <dialog
      ref={dialogRef}
      class="word-bubble stats-bubble"
      aria-labelledby="stats-bubble-title"
      {...({ closedby: "any" } as Record<string, string>)}
    >
      <div class="word-bubble-inner stats-bubble-inner">
        <span class="word-bubble-watermark" aria-hidden="true">
          Σ
        </span>

        <div class="word-bubble-content stats-content">
          <div class="stats-header">
            <h2
              ref={titleRef}
              class="stats-title"
              id="stats-bubble-title"
              tabindex="-1"
            >
              Estatísticas do arquivo
            </h2>
            <span class="word-bubble-rule" aria-hidden="true" />
          </div>

          <div class="stats-kpis">
            <div class="stats-kpi">
              <strong class="stats-kpi-val">{stats().totalWords.toLocaleString("pt-PT")}</strong>
              <span class="stats-kpi-label">palavras únicas</span>
            </div>
            <div class="stats-kpi">
              <strong class="stats-kpi-val">
                {stats().firstYear}–{stats().lastYear}
              </strong>
              <span class="stats-kpi-label">{stats().totalYears} anos de arquivo</span>
            </div>
            <Show when={stats().peakYear}>
              {(peak) => (
                <div class="stats-kpi">
                  <strong class="stats-kpi-val">{peak().year}</strong>
                  <span class="stats-kpi-label">ano recorde ({peak().total} palavras)</span>
                </div>
              )}
            </Show>
            <div class="stats-kpi">
              <strong class="stats-kpi-val">{REPEAT_STATS.totalRepeats}</strong>
              <span class="stats-kpi-label">
                repetições ({REPEAT_STATS.repeatRatePct.toLocaleString("pt-PT")}%)
              </span>
            </div>
          </div>

          {/* Interactive Author Legend */}
          <div class="stats-legend-row">
            <div class="stats-legend" role="group" aria-label="Filtrar gráficos por autor">
              <For each={stats().authorsRanked}>
                {(item) => {
                  const isSelected = () => focusedAuthor() === item.author;
                  const isDimmed = () => focusedAuthor() !== null && !isSelected();
                  return (
                    <button
                      type="button"
                      class="stats-legend-btn"
                      classList={{ "is-selected": isSelected(), "is-dimmed": isDimmed() }}
                      aria-pressed={isSelected()}
                      onClick={() => toggleAuthor(item.author)}
                    >
                      <span class="stats-dot" style={{ "background-color": item.color }} aria-hidden="true" />
                      <span>{getShortAuthorName(item.author)}</span>
                    </button>
                  );
                }}
              </For>
            </div>

            <Show when={focusedAuthor()}>
              {(author) => (
                <button
                  type="button"
                  class="stats-drill-cta"
                  style={{ "--drill-color": getAuthorColor(author()) }}
                  onClick={() => drillToAuthor(author())}
                >
                  Ver as {stats().authorTotals.get(author()) ?? 0} palavras de{" "}
                  {getShortAuthorName(author())} →
                </button>
              )}
            </Show>
          </div>

          {/* Graph 1: Stacked Words per Year + Smooth Trajectory */}
          <section class="stats-block" aria-labelledby="stats-chart-years">
            <div class="stats-block-head">
              <h3 class="stats-block-title" id="stats-chart-years">
                Palavras por ano
              </h3>
              <span class="stats-block-hint">
                {focusedAuthor()
                  ? `A mostrar apenas ${focusedAuthor()} no gráfico`
                  : "Passe ou clique num ano para explorar e filtrar por autor"}
              </span>
            </div>

            <div class="stats-chart-wrap">
              <svg
                class="stats-svg"
                viewBox={`0 0 ${chartW} ${chartH}`}
                role="img"
                aria-label="Gráfico de barras empilhadas de palavras publicadas por ano e por autor entre 2015 e 2026"
              >
                {/* Horizontal guide hairlines */}
                <For each={[0.25, 0.5, 0.75, 1]}>
                  {(ratio) => {
                    const y = padT + plotH - ratio * plotH;
                    return (
                      <line
                        x1={padL}
                        y1={y}
                        x2={chartW - padR}
                        y2={y}
                        class="chart-grid-line"
                      />
                    );
                  }}
                </For>

                {/* Baseline */}
                <line
                  x1={padL}
                  y1={padT + plotH}
                  x2={chartW - padR}
                  y2={padT + plotH}
                  class="chart-baseline"
                />

                {/* Subtle trajectory curve behind bars */}
                <path d={smoothCurvePath()} class="chart-trend-line" />

                {/* Stacked year columns */}
                <For each={stats().yearStats}>
                  {(ys, idx) => {
                    const colW = () => plotW / stats().yearStats.length;
                    const barW = () => Math.min(34, colW() * 0.56);
                    const xCenter = () => padL + idx() * colW() + colW() / 2;
                    const xBar = () => xCenter() - barW() / 2;
                    const val = () => (focusedAuthor() ? ys.filteredTotal : ys.total);
                    const totalH = () =>
                      val() > 0 ? Math.max(4, (val() / stats().maxYearValue) * plotH) : 0;
                    const topY = () => padT + plotH - totalH();
                    const isSelected = () => activeYearStat()?.year === ys.year;

                    return (
                      <g
                        class="chart-col-group"
                        classList={{ "is-selected": isSelected() }}
                        onMouseEnter={() => setSelectedYear(ys.year)}
                        onClick={() => setSelectedYear(ys.year)}
                      >
                        <rect
                          x={padL + idx() * colW()}
                          y={0}
                          width={colW()}
                          height={chartH}
                          class="chart-hit"
                        />

                        <Show when={isSelected()}>
                          <rect
                            x={xBar() - 6}
                            y={padT - 18}
                            width={barW() + 12}
                            height={plotH + 22}
                            rx="8"
                            class="chart-col-glow"
                          />
                        </Show>

                        <For each={ys.segments}>
                          {(seg, segIdx) => {
                            const segBottom = () =>
                              padT + plotH - (seg.yStart / stats().maxYearValue) * plotH;
                            const segTop = () =>
                              padT + plotH - (seg.yEnd / stats().maxYearValue) * plotH;
                            const h = () => Math.max(1.5, segBottom() - segTop());
                            const isTop = () => segIdx() === ys.segments.length - 1;
                            return (
                              <rect
                                x={xBar()}
                                y={segTop()}
                                width={barW()}
                                height={h()}
                                rx={isTop() ? 4 : 1}
                                fill={seg.color}
                                class="chart-bar-seg"
                              />
                            );
                          }}
                        </For>

                        <text
                          x={xCenter()}
                          y={Math.max(15, topY() - 7)}
                          text-anchor="middle"
                          class="chart-val-label"
                          classList={{ "is-selected": isSelected() }}
                        >
                          {val()}
                        </text>

                        <text
                          x={xCenter()}
                          y={chartH - 8}
                          text-anchor="middle"
                          class="chart-year-label"
                          classList={{ "is-selected": isSelected() }}
                        >
                          {ys.year}
                        </text>
                      </g>
                    );
                  }}
                </For>
              </svg>
            </div>

            {/* Interactive Year Spotlight (each author drills straight to their words in that year) */}
            <Show when={activeYearStat()}>
              {(ys) => (
                <div class="year-spotlight">
                  <div class="year-spotlight-head">
                    <span class="year-spotlight-title">
                      <strong>{ys().year}</strong> · {ys().total}{" "}
                      {ys().total === 1 ? "palavra" : "palavras"}
                    </span>
                    <button
                      type="button"
                      class="year-spotlight-winner-btn"
                      title={`Filtrar palavras de ${ys().leader.author} em ${ys().year}`}
                      onClick={() => drillToAuthor(ys().leader.author, ys().year)}
                    >
                      Líder:{" "}
                      <strong style={{ color: ys().leader.color }}>{ys().leader.author}</strong>{" "}
                      ({ys().leader.count}, {ys().leader.pct}%) →
                    </button>
                  </div>

                  <div class="year-spotlight-strip" aria-hidden="true">
                    <For each={ys().breakdown}>
                      {(b) => (
                        <span
                          class="year-spotlight-slice"
                          style={{
                            width: `${(b.count / ys().total) * 100}%`,
                            "background-color": b.color,
                          }}
                        />
                      )}
                    </For>
                  </div>

                  <div class="year-spotlight-list">
                    <For each={ys().breakdown}>
                      {(b) => (
                        <button
                          type="button"
                          class="year-spotlight-item-btn"
                          style={{ "--drill-color": b.color }}
                          title={`Ver palavras de ${b.author} em ${ys().year}`}
                          onClick={() => drillToAuthor(b.author, ys().year)}
                        >
                          <span
                            class="stats-dot"
                            style={{ "background-color": b.color }}
                            aria-hidden="true"
                          />
                          <span>{getShortAuthorName(b.author)}</span>
                          <strong>{b.count}</strong>
                        </button>
                      )}
                    </For>
                  </div>
                </div>
              )}
            </Show>
          </section>

          {/* Graph 2 + 3: Annual Champions & Author Totals (both drill straight to that person's words) */}
          <div class="stats-split">
            <section class="stats-block" aria-labelledby="stats-champions">
              <div class="stats-block-head">
                <h3 class="stats-block-title" id="stats-champions">
                  Quem publicou mais por ano
                </h3>
                <span class="stats-block-hint">Clique para ver o líder desse ano</span>
              </div>
              <ol class="champions-list">
                <For each={stats().yearStatsDesc}>
                  {(ys) => (
                    <li>
                      <button
                        type="button"
                        class="champion-row"
                        classList={{ "is-selected": activeYearStat()?.year === ys.year }}
                        title={`Ver palavras de ${ys.leader.author} em ${ys.year}`}
                        onMouseEnter={() => setSelectedYear(ys.year)}
                        onClick={() => drillToAuthor(ys.leader.author, ys.year)}
                      >
                        <span class="champion-year">{ys.year}</span>
                        <span class="champion-name" style={{ color: ys.leader.color }}>
                          {getShortAuthorName(ys.leader.author)}
                        </span>
                        <span class="champion-bar-track" aria-hidden="true">
                          <span
                            class="champion-bar-fill"
                            style={{
                              width: `${ys.leader.pct}%`,
                              "background-color": ys.leader.color,
                            }}
                          />
                        </span>
                        <span class="champion-score">
                          {ys.leader.count}/{ys.total}
                        </span>
                      </button>
                    </li>
                  )}
                </For>
              </ol>
            </section>

            <section class="stats-block" aria-labelledby="stats-authors">
              <div class="stats-block-head">
                <h3 class="stats-block-title" id="stats-authors">
                  Ranking geral
                </h3>
                <span class="stats-block-hint">Clique num autor para filtrar</span>
              </div>
              <ol class="author-rank-list">
                <For each={stats().authorsRanked}>
                  {(a) => {
                    const maxCount = () => stats().authorsRanked[0]?.count || 1;
                    return (
                      <li>
                        <button
                          type="button"
                          class="author-rank-row"
                          title={`Mostrar apenas as palavras de ${a.author}`}
                          onClick={() => drillToAuthor(a.author)}
                        >
                          <div class="author-rank-top">
                            <span class="author-rank-name">{a.author}</span>
                            <span class="author-rank-nums">
                              <strong>{a.count}</strong> ({a.pct}%)
                            </span>
                          </div>
                          <span class="author-rank-track" aria-hidden="true">
                            <span
                              class="author-rank-fill"
                              style={{
                                width: `${(a.count / maxCount()) * 100}%`,
                                "background-color": a.color,
                              }}
                            />
                          </span>
                        </button>
                      </li>
                    );
                  }}
                </For>
              </ol>

              <Show when={stats().busiestDay.date}>
                <div class="stats-curiosity-row">
                  <span class="stats-curiosity-label">
                    Dia recorde: <strong>{stats().busiestDay.count} palavras</strong> (
                    {formatLongDate(stats().busiestDay.date)})
                  </span>
                </div>
              </Show>

              <Show when={stats().longestWord}>
                {(lw) => (
                  <div class="stats-curiosity">
                    <span class="stats-curiosity-label">
                      Palavra mais longa ({lw().word.length} letras · média {stats().avgLength})
                    </span>
                    <button
                      type="button"
                      class="stats-curiosity-word"
                      onClick={() => {
                        props.onClose();
                        props.onJumpToWord(lw());
                      }}
                    >
                      {lw().word}
                    </button>
                  </div>
                )}
              </Show>
            </section>
          </div>

          {/* Section 4: Repeated Words Analytics */}
          <section class="stats-repeats-section" aria-labelledby="stats-repeats-title">
            <div class="stats-block-head">
              <h3 class="stats-block-title" id="stats-repeats-title">
                Palavras repetidas no chat
              </h3>
              <span class="stats-block-hint">
                {REPEAT_STATS.totalRepeats} repetições em {REPEAT_STATS.distinctRepeatedWords}{" "}
                palavras ({REPEAT_STATS.totalSubmissions.toLocaleString("pt-PT")} envios no total)
              </span>
            </div>

            <div class="stats-repeats-grid">
              {/* Left: Who repeated the most (total vs self-repeats) */}
              <div class="stats-subblock">
                <div class="stats-subblock-head">
                  <h4 class="stats-subblock-title">Quem mais repetiu</h4>
                  <span class="repeat-key" aria-hidden="true">
                    <span class="repeat-key-item">
                      <span class="repeat-key-swatch is-self" />
                      próprias
                    </span>
                    <span class="repeat-key-item">
                      <span class="repeat-key-swatch is-other" />
                      de outros
                    </span>
                  </span>
                </div>

                <ol class="author-rank-list">
                  <For each={REPEAT_STATS.byAuthor}>
                    {(item) => {
                      const color = getAuthorColor(item.author);
                      const totalPct = (item.repeats / maxAuthorRepeats) * 100;
                      const selfRatio = item.repeats > 0 ? (item.selfRepeats / item.repeats) * 100 : 0;
                      return (
                        <li>
                          <button
                            type="button"
                            class="author-rank-row"
                            title={`Mostrar apenas as palavras de ${item.author}`}
                            onClick={() => drillToAuthor(item.author)}
                          >
                            <div class="author-rank-top">
                              <span class="author-rank-name">{item.author}</span>
                              <span class="author-rank-nums">
                                <strong>{item.repeats}</strong>
                                {item.selfRepeats > 0 ? ` (${item.selfRepeats} próprias)` : ""}
                              </span>
                            </div>
                            <span class="author-rank-track" aria-hidden="true">
                              <span
                                class="repeat-bar-total"
                                style={{
                                  width: `${totalPct}%`,
                                  "--bar-color": color,
                                }}
                              >
                                <span
                                  class="repeat-bar-self"
                                  style={{
                                    width: `${selfRatio}%`,
                                    "background-color": color,
                                  }}
                                />
                              </span>
                            </span>
                          </button>
                        </li>
                      );
                    }}
                  </For>
                </ol>
              </div>

              {/* Right: Top repeated words (click jumps straight to word on wall) */}
              <div class="stats-subblock">
                <div class="stats-subblock-head">
                  <h4 class="stats-subblock-title">As mais repetidas</h4>
                  <span class="stats-block-hint">Clique para ir à palavra</span>
                </div>

                <ol class="repeat-words-list">
                  <For each={REPEAT_STATS.topRepeatedWords}>
                    {(rw) => {
                      const color = getAuthorColor(rw.firstAuthor);
                      const firstYear = rw.firstDate.slice(0, 4);
                      const lastYear = rw.lastDate.slice(0, 4);
                      return (
                        <li>
                          <button
                            type="button"
                            class="repeat-word-btn"
                            title={`1.ª vez por ${rw.firstAuthor} (${firstYear}${lastYear !== firstYear ? `–${lastYear}` : ""})`}
                            onClick={() => drillToWordText(rw.word)}
                          >
                            <span
                              class="stats-dot"
                              style={{ "background-color": color }}
                              aria-hidden="true"
                            />
                            <span class="repeat-word-text">{rw.word}</span>
                            <span class="repeat-word-count">{rw.count}×</span>
                          </button>
                        </li>
                      );
                    }}
                  </For>
                </ol>
              </div>
            </div>
          </section>
        </div>
      </div>
    </dialog>
  );
};
