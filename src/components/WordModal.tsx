import { Show, createEffect, createSignal, onCleanup, onMount, type Component } from "solid-js";
import type { DescriptionSource, WordEntry } from "../data/words";
import { formatLongDate } from "../lib/dates";
import { attachDialogFallbacks, closeTopLayerDialog } from "../lib/topLayer";

function getSourceMeta(word: string, source: DescriptionSource) {
  if (source === "priberam") {
    return {
      url: `https://dicionario.priberam.org/pt-pt/${encodeURIComponent(word)}`,
      title: "Fonte: Dicionário Priberam",
      ariaLabel: `Ver «${word}» no Dicionário Priberam`,
    };
  }
  return {
    url: `https://natura.di.uminho.pt/~jj/pln/calao/dicionario#:~:text=${encodeURIComponent(word)}`,
    title: "Fonte: Dicionário de Calão",
    ariaLabel: `Ver «${word}» no Dicionário de Calão`,
  };
}

interface WordModalProps {
  word: WordEntry | null;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onShare: (word: WordEntry) => void;
}

let lastAnnouncement = "";

export const WordModal: Component<WordModalProps> = (props) => {
  let dialogRef: HTMLDialogElement | undefined;
  let titleRef: HTMLHeadingElement | undefined;
  let feedbackTimer: ReturnType<typeof setTimeout> | undefined;

  const [copyState, setCopyState] = createSignal<"idle" | "copied" | "failed">("idle");
  const [statusMessage, setStatusMessage] = createSignal("");

  const clearFeedback = () => {
    if (feedbackTimer) {
      clearTimeout(feedbackTimer);
      feedbackTimer = undefined;
    }
    setCopyState("idle");
    setStatusMessage("");
  };

  onMount(() => {
    if (!dialogRef) return;
    const detachFallbacks = attachDialogFallbacks(dialogRef);

    const handleClose = () => {
      clearFeedback();
      if (props.word !== null) {
        props.onClose();
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (!dialogRef?.open) return;
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        props.onPrev();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        props.onNext();
      }
    };

    dialogRef.addEventListener("close", handleClose);
    dialogRef.addEventListener("keydown", handleKeyDown);

    onCleanup(() => {
      clearFeedback();
      detachFallbacks();
      dialogRef?.removeEventListener("close", handleClose);
      dialogRef?.removeEventListener("keydown", handleKeyDown);
    });
  });

  createEffect(() => {
    const active = props.word;
    clearFeedback();
    if (!dialogRef) return;
    if (active && !dialogRef.open) {
      dialogRef.removeAttribute("data-closing");
      dialogRef.showModal();
      requestAnimationFrame(() => {
        titleRef?.focus({ preventScroll: true });
      });
    } else if (!active && dialogRef.open) {
      void closeTopLayerDialog(dialogRef);
    }
  });

  const reportCopy = (ok: boolean) => {
    if (feedbackTimer) clearTimeout(feedbackTimer);
    setCopyState("idle");
    setStatusMessage("");

    let message = ok ? "Link copiado" : "Falha ao copiar";
    if (message === lastAnnouncement) message += "\u00A0";
    lastAnnouncement = message;

    requestAnimationFrame(() => {
      setCopyState(ok ? "copied" : "failed");
      setStatusMessage(message);
    });

    feedbackTimer = setTimeout(() => {
      setCopyState("idle");
      setStatusMessage("");
      feedbackTimer = undefined;
    }, 2200);
  };

  const handleShare = async (entry: WordEntry) => {
    const shareUrl = `${window.location.origin}${window.location.pathname}?palavra=${encodeURIComponent(entry.id)}`;
    props.onShare(entry);

    try {
      await navigator.clipboard.writeText(shareUrl);
      reportCopy(true);
    } catch {
      reportCopy(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      class="word-bubble"
      aria-labelledby="word-bubble-title"
      {...({ closedby: "any" } as Record<string, string>)}
    >
      <Show when={props.word}>
        {(entry) => (
          <div class="word-bubble-inner">
            <span class="word-bubble-watermark" aria-hidden="true">
              {entry().word.charAt(0).toUpperCase()}
            </span>

            <div class="word-bubble-content">
              <h2
                ref={titleRef}
                class="word-bubble-title"
                id="word-bubble-title"
                tabindex="-1"
              >
                {entry().word}
              </h2>

              <span class="word-bubble-rule" aria-hidden="true" />

              <p class="word-bubble-definition">
                <Show
                  when={entry().description}
                  fallback={
                    <span class="word-bubble-empty">
                      Sem descrição registada.
                    </span>
                  }
                >
                  {entry().description}
                </Show>
              </p>

              <footer class="word-bubble-footer">
                <div class="word-bubble-meta">
                  <time class="word-bubble-date" dateTime={entry().date}>
                    {formatLongDate(entry().date)}
                  </time>
                  <Show when={entry().author}>
                    {(author) => <span class="word-bubble-author">{author()}</span>}
                  </Show>
                </div>

                <div class="word-bubble-actions">
                  <span
                    class="share-tip"
                    classList={{
                      "is-visible": copyState() !== "idle",
                      "is-failed": copyState() === "failed",
                    }}
                    role="status"
                  >
                    {statusMessage()}
                  </span>

                  <Show when={entry().source}>
                    {(src) => {
                      const meta = () => getSourceMeta(entry().word, src());
                      return (
                        <a
                          class="bubble-source-btn"
                          classList={{
                            "is-priberam": src() === "priberam",
                            "is-calao": src() === "calao",
                          }}
                          href={meta().url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={meta().ariaLabel}
                          title={meta().title}
                        >
                          <Show
                            when={src() === "priberam"}
                            fallback={
                              <svg
                                width="16"
                                height="16"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="2"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                aria-hidden="true"
                              >
                                <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
                                <line x1="12" y1="8.5" x2="12" y2="12.5" />
                                <line x1="12" y1="15.5" x2="12.01" y2="15.5" />
                              </svg>
                            }
                          >
                            <svg
                              width="16"
                              height="16"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              stroke-width="2"
                              stroke-linecap="round"
                              stroke-linejoin="round"
                              aria-hidden="true"
                            >
                              <path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z" />
                              <path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z" />
                            </svg>
                          </Show>
                        </a>
                      );
                    }}
                  </Show>

                  <button
                    type="button"
                    class="bubble-share-btn"
                    aria-label={`Partilhar link de ${entry().word}`}
                    title="Partilhar link"
                    data-copied={copyState() === "copied" ? "" : undefined}
                    data-failed={copyState() === "failed" ? "" : undefined}
                    onClick={() => void handleShare(entry())}
                  >
                    <Show
                      when={copyState() === "copied"}
                      fallback={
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
                          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                        </svg>
                      }
                    >
                      <svg
                        width="17"
                        height="17"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2.25"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        aria-hidden="true"
                      >
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    </Show>
                  </button>
                </div>
              </footer>
            </div>
          </div>
        )}
      </Show>
    </dialog>
  );
};
