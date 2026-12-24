import { useEffect, useRef, type ReactNode } from "react";
import { useT } from "../i18n";

interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

let nextModalId = 1;
const modalStack: number[] = [];

export default function Modal({ title, onClose, children }: ModalProps) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const idRef = useRef(0);
  if (idRef.current === 0) idRef.current = nextModalId++;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const id = idRef.current;
    modalStack.push(id);
    const handler = (event: KeyboardEvent) => {
      // Only the top-most mounted modal reacts to Escape.
      if (event.key !== "Escape" || modalStack[modalStack.length - 1] !== id) return;
      event.stopPropagation();
      onCloseRef.current();
    };
    window.addEventListener("keydown", handler);
    return () => {
      window.removeEventListener("keydown", handler);
      const index = modalStack.lastIndexOf(id);
      if (index >= 0) modalStack.splice(index, 1);
    };
  }, []);

  useEffect(() => {
    const panel = ref.current;
    if (!panel) return;
    const previous = document.activeElement as HTMLElement | null;

    const focusable = () =>
      Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        )
      ).filter((element) => !element.hasAttribute("disabled") && element.offsetParent !== null);

    if (!panel.contains(document.activeElement)) {
      const first = panel.querySelector<HTMLElement>("[autofocus]") ?? focusable()[0];
      (first ?? panel).focus();
    }

    const trap = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const items = focusable();
      if (items.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const index = items.indexOf(document.activeElement as HTMLElement);
      if (event.shiftKey && index <= 0) {
        event.preventDefault();
        items[items.length - 1].focus();
      } else if (!event.shiftKey && index === items.length - 1) {
        event.preventDefault();
        items[0].focus();
      }
    };
    panel.addEventListener("keydown", trap);
    return () => {
      panel.removeEventListener("keydown", trap);
      previous?.focus?.();
    };
  }, []);

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (ref.current && !ref.current.contains(event.target as Node)) onClose();
      }}
    >
      <div
        className="modal-panel"
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
      >
        <div className="modal-head">
          <h3>{title}</h3>
          <div className="modal-head-actions">
            <kbd className="modal-esc" aria-hidden="true">Esc</kbd>
            <button
              className="btn ghost icon modal-close"
              onClick={onClose}
              aria-label={t("Close")}
              title={t("Close")}
            >
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
                <path d="M3.2 3.2l9.6 9.6M12.8 3.2L3.2 12.8" />
              </svg>
            </button>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
