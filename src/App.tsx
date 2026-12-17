import { For, Show, createEffect, createMemo, createSignal, onCleanup, onMount } from "solid-js";
import { WORDS, type WordEntry } from "./data/words";
import { WordModal } from "./components/WordModal";
import { StatsModal } from "./components/StatsModal";
import { YearScrubber } from "./components/YearScrubber";
import { MAIN_AUTHORS, getAuthorColor } from "./lib/authors";
import { comparePlainDates } from "./lib/dates";
import { attachDialogFallbacks, closeTopLayerDialog } from "./lib/topLayer";

const YOUTUBE_EMBED_URL = "https://www.youtube-nocookie.com/embed/vdDN-KQ9P1k";

function normalizeQuery(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

interface YearGroup {
  year: number;
  items: WordEntry[];
}

export function App() {
  const initialSlug =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("palavra")
      : null;
  const initialSharedId =
    initialSlug && WORDS.some((w) => w.id === initialSlug) ? initialSlug : null;

  const [searchQuery, setSearchQuery] = createSignal("");
  const [selectedAuthor, setSelectedAuthor] = createSignal<string | null>(null);
  const [selectedWordId, setSelectedWordId] = createSignal<string | null>(null);
  const [highlightedWordId, setHighlightedWordId] = createSignal<string | null>(initialSharedId);
  const [forcedVisibleUntil, setForcedVisibleUntil] = createSignal<number>(-1);
  const [showScrollTop, setShowScrollTop] = createSignal(false);
  const [isScrolledPastHeader, setIsScrolledPastHeader] = createSignal(false);
  const [infoOpen, setInfoOpen] = createSignal(false);
  const [statsOpen, setStatsOpen] = createSignal(false);

  let searchInputRef: HTMLInputElement | undefined;
  let infoDialogRef: HTMLDialogElement | undefined;
  let infoTitleRef: HTMLHeadingElement | undefined;

  const filteredWords = createMemo<WordEntry[]>(() => {
    const query = normalizeQuery(searchQuery());
    const author = selectedAuthor();

    const matched = WORDS.filter((entry) => {
      if (author && entry.author !== author) return false;
      if (query && !entry.searchKey.includes(query)) return false;
      return true;
    });

    return matched.sort((a, b) => {
      const cmp = comparePlainDates(b.date, a.date);
      return cmp !== 0 ? cmp : a.order - b.order;
    });
  });

  const yearGroups = createMemo<YearGroup[]>(() => {
    const map = new Map<number, WordEntry[]>();
    for (const entry of filteredWords()) {
      const list = map.get(entry.year);
      if (list) list.push(entry);
      else map.set(entry.year, [entry]);
    }
    return Array.from(map.entries()).map(([year, items]) => ({ year, items }));
  });

  const scrubberYears = createMemo(() =>
    yearGroups().map((g) => ({ year: g.year, count: g.items.length }))
  );

  const highlightedGroupIndex = createMemo(() => {
    const targetId = highlightedWordId();
    if (!targetId) return -1;
    return yearGroups().findIndex((g) => g.items.some((item) => item.id === targetId));
  });

  const selectedWord = createMemo(() => {
    const id = selectedWordId();
    if (!id) return null;
    return WORDS.find((w) => w.id === id) ?? null;
  });

  const syncUrl = (slug: string | null) => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (slug) url.searchParams.set("palavra", slug);
    else url.searchParams.delete("palavra");
    window.history.replaceState({}, "", url.toString());
  };

  const scrollToWord = (slug: string, behavior: ScrollBehavior = "smooth") => {
    const el = document.getElementById(`word-${slug}`);
    if (el) {
      el.scrollIntoView({ behavior, block: "center" });
    }
  };

  const jumpToYear = (year: number, index: number, instant = false) => {
    setForcedVisibleUntil((prev) => Math.max(prev, index));
    const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const behavior: ScrollBehavior = instant || prefersReduced ? "auto" : "smooth";

    requestAnimationFrame(() => {
      const el = document.getElementById(`year-${year}`);
      if (el) {
        const top = el.getBoundingClientRect().top + window.scrollY - 24;
        window.scrollTo({ top: Math.max(0, top), behavior });
      }
    });
  };

  const toggleAuthorFilter = (fullName: string) => {
    setSelectedAuthor((prev) => (prev === fullName ? null : fullName));
    setForcedVisibleUntil(-1);
    if (highlightedWordId()) {
      setHighlightedWordId(null);
      syncUrl(null);
    }
  };

  const filterFromStats = (author: string, targetYear?: number) => {
    setSearchQuery("");
    setSelectedAuthor(author);
    setHighlightedWordId(null);
    syncUrl(null);

    const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const behavior: ScrollBehavior = prefersReduced ? "auto" : "smooth";

    if (targetYear !== undefined) {
      requestAnimationFrame(() => {
        const groups = yearGroups();
        const idx = groups.findIndex((g) => g.year === targetYear);
        if (idx >= 0) {
          setForcedVisibleUntil((prev) => Math.max(prev, idx));
          requestAnimationFrame(() => {
            const el = document.getElementById(`year-${targetYear}`);
            if (el) {
              const top = el.getBoundingClientRect().top + window.scrollY - 24;
              window.scrollTo({ top: Math.max(0, top), behavior });
            }
          });
        }
      });
    } else {
      setForcedVisibleUntil(-1);
      window.scrollTo({ top: 0, behavior });
    }
  };

  const openWord = (entry: WordEntry) => {
    setSelectedWordId(entry.id);
    if (highlightedWordId() !== entry.id) {
      setHighlightedWordId(null);
    }
    syncUrl(entry.id);
  };

  const closeWord = () => {
    setSelectedWordId(null);
    if (!highlightedWordId()) {
      syncUrl(null);
    }
  };

  const jumpToWord = (entry: WordEntry) => {
    setSearchQuery("");
    setSelectedAuthor(null);
    setHighlightedWordId(entry.id);
    syncUrl(entry.id);
    const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        scrollToWord(entry.id, prefersReduced ? "auto" : "smooth");
      });
    });
  };

  const stepModal = (delta: number) => {
    const list = filteredWords().length > 0 ? filteredWords() : [...WORDS];
    const currentId = selectedWordId();
    if (!currentId) return;
    const idx = list.findIndex((w) => w.id === currentId);
    const nextIdx = idx >= 0 ? (idx + delta + list.length) % list.length : 0;
    const nextWord = list[nextIdx];
    setSelectedWordId(nextWord.id);
    setHighlightedWordId(null);
    syncUrl(nextWord.id);
  };

  createEffect(() => {
    const open = infoOpen();
    if (!infoDialogRef) return;
    if (open && !infoDialogRef.open) {
      infoDialogRef.removeAttribute("data-closing");
      infoDialogRef.showModal();
      requestAnimationFrame(() => {
        infoTitleRef?.focus({ preventScroll: true });
      });
    } else if (!open && infoDialogRef.open) {
      void closeTopLayerDialog(infoDialogRef);
    }
  });

  onMount(() => {
    let detachInfoFallbacks: (() => void) | undefined;
    const handleInfoClose = () => {
      if (infoOpen()) setInfoOpen(false);
    };

    if (infoDialogRef) {
      detachInfoFallbacks = attachDialogFallbacks(infoDialogRef);
      infoDialogRef.addEventListener("close", handleInfoClose);
    }

    if (initialSharedId) {
      const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      void document.fonts.ready.then(() => {
        requestAnimationFrame(() => {
          scrollToWord(initialSharedId, prefersReduced ? "auto" : "smooth");
        });
      });
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (selectedWordId() !== null || infoOpen() || statsOpen()) return;
      const target = event.target as HTMLElement | null;
      const isEditing =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target?.isContentEditable;

      if (event.key === "/" && !isEditing) {
        event.preventDefault();
        searchInputRef?.focus();
      }
    };

    const handleScroll = () => {
      const y = window.scrollY;
      setShowScrollTop(y > 320);
      setIsScrolledPastHeader(y > 180);
    };
    handleScroll();

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleScroll, { passive: true });
    onCleanup(() => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleScroll);
      detachInfoFallbacks?.();
      infoDialogRef?.removeEventListener("close", handleInfoClose);
    });
  });

  const scrollToTop = () => {
    const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: prefersReduced ? "auto" : "smooth" });
  };

  const hasActiveFilter = () => searchQuery().trim().length > 0 || selectedAuthor() !== null;

  return (
    <div class="page">
      <a class="skip-link" href="#palavras">
        Ir para as palavras
      </a>

      <header class="masthead">
        <div class="container masthead-inner">
          <div class="masthead-top">
            <h1 class="site-title">Palavras, palavrinhas e palavrões</h1>

            <div class="masthead-actions">
              <button
                type="button"
                class="icon-trigger-btn"
                aria-label="Estatísticas do arquivo"
                title="Estatísticas"
                onClick={() => setStatsOpen(true)}
              >
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <line x1="18" y1="20" x2="18" y2="10" />
                  <line x1="12" y1="20" x2="12" y2="4" />
                  <line x1="6" y1="20" x2="6" y2="14" />
                </svg>
              </button>

              <button
                type="button"
                class="icon-trigger-btn"
                aria-label="Informação sobre o arquivo"
                title="Informação"
                onClick={() => setInfoOpen(true)}
              >
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="16" x2="12" y2="12" />
                  <line x1="12" y1="8" x2="12.01" y2="8" />
                </svg>
              </button>
            </div>
          </div>

          <div class="search-controls">
            <div class="search-wrap">
              <label class="sr-only" for="word-search">
                Procurar palavra ou descrição
              </label>
              <svg
                class="search-icon"
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                ref={searchInputRef}
                id="word-search"
                class="search-input"
                classList={{ "has-value": searchQuery().length > 0 }}
                type="search"
                aria-label="Procurar palavra ou descrição"
                value={searchQuery()}
                onInput={(e) => {
                  setSearchQuery(e.currentTarget.value);
                  if (highlightedWordId()) {
                    setHighlightedWordId(null);
                    syncUrl(null);
                  }
                }}
              />
              <Show when={searchQuery().length > 0}>
                <button
                  type="button"
                  class="search-clear"
                  aria-label="Limpar pesquisa"
                  onClick={() => {
                    setSearchQuery("");
                    searchInputRef?.focus();
                  }}
                >
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </Show>
            </div>

            <nav class="author-filter-bar" aria-label="Filtrar palavras por pessoa">
              <For each={MAIN_AUTHORS}>
                {(author) => {
                  const isActive = () => selectedAuthor() === author.fullName;
                  const isDimmed = () => selectedAuthor() !== null && !isActive();
                  return (
                    <button
                      type="button"
                      class="author-filter-btn"
                      classList={{ "is-active": isActive(), "is-dimmed": isDimmed() }}
                      style={{ "--author-color": author.color }}
                      aria-pressed={isActive()}
                      onClick={() => toggleAuthorFilter(author.fullName)}
                    >
                      {author.shortName}
                    </button>
                  );
                }}
              </For>
            </nav>

            <Show when={hasActiveFilter()}>
              <div class="filter-status" aria-live="polite">
                <span class="search-count">
                  {filteredWords().length}{" "}
                  {filteredWords().length === 1 ? "palavra" : "palavras"}
                  <Show when={selectedAuthor()}>
                    {(author) => (
                      <>
                        {" · "}
                        <span
                          class="filter-status-author"
                          style={{ color: getAuthorColor(author()) }}
                        >
                          {author()}
                        </span>
                      </>
                    )}
                  </Show>
                </span>
                <Show when={selectedAuthor() !== null}>
                  <button
                    type="button"
                    class="filter-clear-link"
                    onClick={() => {
                      setSelectedAuthor(null);
                      setForcedVisibleUntil(-1);
                    }}
                  >
                    Mostrar todos
                  </button>
                </Show>
              </div>
            </Show>
          </div>
        </div>
      </header>

      <main id="palavras" class="container words-main">
        <Show
          when={yearGroups().length > 0}
          fallback={
            <div class="empty-state">
              <p>
                Nenhuma palavra encontrada
                <Show when={searchQuery().trim().length > 0}>
                  {" "}
                  para “{searchQuery()}”
                </Show>
                <Show when={selectedAuthor()}>
                  {(author) => <> em {author()}</>}
                </Show>
                .
              </p>
              <button
                type="button"
                class="empty-reset"
                onClick={() => {
                  setSearchQuery("");
                  setSelectedAuthor(null);
                  setForcedVisibleUntil(-1);
                  searchInputRef?.focus();
                }}
              >
                Mostrar todas as palavras
              </button>
            </div>
          }
        >
          <For each={yearGroups()}>
            {(group, groupIndex) => {
              const shouldDefer = () => {
                const idx = groupIndex();
                if (idx === 0) return false;
                if (idx <= forcedVisibleUntil()) return false;
                const hi = highlightedGroupIndex();
                if (hi >= 0 && idx <= hi) return false;
                return true;
              };

              return (
                <section
                  class="year-section"
                  classList={{ "deferred-year": shouldDefer() }}
                  data-year-section={group.year}
                  aria-labelledby={`year-${group.year}`}
                >
                  <div class="year-header">
                    <h2 class="year-title" id={`year-${group.year}`}>
                      {group.year}
                    </h2>
                    <span class="year-count">
                      {group.items.length} {group.items.length === 1 ? "palavra" : "palavras"}
                    </span>
                  </div>

                  <div class="year-flow" role="list">
                    <For each={group.items}>
                      {(entry) => (
                        <span class="word-slot" role="listitem">
                          <button
                            id={`word-${entry.id}`}
                            type="button"
                            class={`word-btn scale-${entry.scale}`}
                            classList={{
                              "is-italic": entry.italic,
                              "is-highlighted": highlightedWordId() === entry.id,
                            }}
                            onClick={() => openWord(entry)}
                          >
                            {entry.word}
                          </button>
                        </span>
                      )}
                    </For>
                  </div>
                </section>
              );
            }}
          </For>
        </Show>
      </main>

      <div
        class="right-rail-dock"
        classList={{ "is-expanded": isScrolledPastHeader() }}
      >
        <YearScrubber
          years={scrubberYears()}
          onSelectYear={jumpToYear}
          onScrubStart={() => setForcedVisibleUntil(yearGroups().length - 1)}
        />

        <button
          type="button"
          class="scroll-top-btn"
          classList={{ "is-visible": showScrollTop() }}
          aria-label="Voltar ao topo"
          title="Voltar ao topo"
          tabindex={showScrollTop() ? 0 : -1}
          onClick={scrollToTop}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.1"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <line x1="12" y1="19" x2="12" y2="5" />
            <polyline points="5 12 12 5 19 12" />
          </svg>
        </button>
      </div>

      <dialog
        ref={infoDialogRef}
        class="word-bubble info-bubble"
        aria-labelledby="info-bubble-title"
        {...({ closedby: "any" } as Record<string, string>)}
      >
        <div class="word-bubble-inner">
          <span class="word-bubble-watermark" aria-hidden="true">
            i
          </span>

          <div class="word-bubble-content">
            <h2
              ref={infoTitleRef}
              class="info-bubble-title"
              id="info-bubble-title"
              tabindex="-1"
            >
              Palavras, palavrinhas e palavrões
            </h2>

            <span class="word-bubble-rule" aria-hidden="true" />

            <p class="word-bubble-definition">
              Inspirado pela crónica de Miguel Esteves Cardoso sobre o prazer das palavras
              portuguesas.
            </p>

            <div class="info-video-frame">
              <Show when={infoOpen()}>
                <iframe
                  class="info-video-iframe"
                  src={YOUTUBE_EMBED_URL}
                  title="Palavras, palavrinhas e palavrões por Miguel Esteves Cardoso"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  referrerpolicy="strict-origin-when-cross-origin"
                  allowfullscreen
                />
              </Show>
            </div>
          </div>
        </div>
      </dialog>

      <StatsModal
        open={statsOpen()}
        words={WORDS}
        onClose={() => setStatsOpen(false)}
        onJumpToWord={jumpToWord}
        onFilterAuthor={filterFromStats}
      />

      <WordModal
        word={selectedWord()}
        onClose={closeWord}
        onPrev={() => stepModal(-1)}
        onNext={() => stepModal(1)}
        onShare={(entry) => {
          setHighlightedWordId(entry.id);
          syncUrl(entry.id);
        }}
      />
    </div>
  );
}
