// Modern top-layer dialog helpers:
// 1. Probes real discrete display transition support (handles Firefox 129+ bug 1882408)
// 2. Smooth exit fallback via [data-closing] when overlay or discrete display transitions are unsupported
// 3. Light-dismiss fallback for browsers without <dialog closedby="any">

let supportsDisplayTransition: boolean | undefined;

export function canTransitionDisplay(): boolean {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (
    typeof window === "undefined" ||
    !window.CSS?.supports?.("transition-behavior", "allow-discrete") ||
    !document.body
  ) {
    return false;
  }

  const probe = document.createElement("div");
  probe.style.cssText =
    "transition: display 1s allow-discrete !important; display: block; position: fixed; visibility: hidden; pointer-events: none;";
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = "none";
  supportsDisplayTransition = getComputedStyle(probe).display === "block";
  probe.remove();
  return supportsDisplayTransition;
}

export function supportsTopLayerExit(): boolean {
  return (
    typeof window !== "undefined" &&
    Boolean(window.CSS?.supports?.("overlay", "auto")) &&
    canTransitionDisplay()
  );
}

export async function closeTopLayerDialog(dialog: HTMLDialogElement): Promise<void> {
  if (!dialog.open) return;

  if (!supportsTopLayerExit()) {
    if (dialog.hasAttribute("data-closing")) return;
    dialog.setAttribute("data-closing", "");
    const animations = dialog.getAnimations({ subtree: true });
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((resolve) => setTimeout(resolve, 600)),
      ]);
    }
    if (!dialog.hasAttribute("data-closing")) return;
    dialog.removeAttribute("data-closing");
  }

  if (dialog.open) {
    dialog.close();
  }
}

export function attachDialogFallbacks(
  dialog: HTMLDialogElement,
  onBeforeClose?: () => void
): () => void {
  const handleCancel = (event: Event) => {
    if (!supportsTopLayerExit()) {
      event.preventDefault();
      onBeforeClose?.();
      void closeTopLayerDialog(dialog);
    }
  };

  dialog.addEventListener("cancel", handleCancel);

  let removeBackdropListener: (() => void) | undefined;

  if (typeof HTMLDialogElement !== "undefined" && !("closedBy" in HTMLDialogElement.prototype)) {
    const handleBackdropClick = (event: MouseEvent) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const isDialogContent =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;

      if (isDialogContent) return;
      onBeforeClose?.();
      void closeTopLayerDialog(dialog);
    };

    dialog.addEventListener("click", handleBackdropClick);
    removeBackdropListener = () => dialog.removeEventListener("click", handleBackdropClick);
  }

  return () => {
    dialog.removeEventListener("cancel", handleCancel);
    removeBackdropListener?.();
  };
}
