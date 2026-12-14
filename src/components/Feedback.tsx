import { useEffect, useRef } from "react";
import { useFeedback } from "../feedback";
import { useT } from "../i18n";
import Modal from "./Modal";

export function Toaster() {
  const t = useT();
  const toasts = useFeedback((s) => s.toasts);
  const dismiss = useFeedback((s) => s.dismiss);

  return (
    <div className="toast-stack" aria-live="polite">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`toast toast-${toast.kind}`}
          role="status"
          onClick={() => dismiss(toast.id)}
        >
          <span>{toast.message}</span>
          <button
            className="toast-close"
            aria-label={t("Dismiss")}
            onClick={(event) => {
              event.stopPropagation();
              dismiss(toast.id);
            }}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}

export function ConfirmHost() {
  const t = useT();
  const confirm = useFeedback((s) => s.confirm);
  const resolveConfirm = useFeedback((s) => s.resolveConfirm);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!confirm) return;
    if (confirm.danger) cancelRef.current?.focus();
    else confirmRef.current?.focus();
  }, [confirm]);

  if (!confirm) return null;

  return (
    <Modal title={t("Please confirm")} onClose={() => resolveConfirm(false)}>
      <p className="import-note">{confirm.message}</p>
      <div className="modal-foot">
        <button ref={cancelRef} className="btn ghost" onClick={() => resolveConfirm(false)}>
          {confirm.cancelLabel ?? t("Cancel")}
        </button>
        <button
          ref={confirmRef}
          className={`btn ${confirm.danger ? "danger" : "primary"}`}
          onClick={() => resolveConfirm(true)}
        >
          {confirm.confirmLabel ?? t("Confirm")}
        </button>
      </div>
    </Modal>
  );
}
