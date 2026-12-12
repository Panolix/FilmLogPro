import { create } from "zustand";

export type ToastKind = "info" | "success" | "danger";

export interface Toast {
  id: number;
  message: string;
  kind: ToastKind;
}

interface ConfirmRequest {
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger: boolean;
  resolve: (ok: boolean) => void;
}

interface FeedbackState {
  toasts: Toast[];
  confirm: ConfirmRequest | null;
  notify: (message: string, kind?: ToastKind) => void;
  dismiss: (id: number) => void;
  askConfirm: (
    message: string,
    options?: { confirmLabel?: string; cancelLabel?: string; danger?: boolean }
  ) => Promise<boolean>;
  resolveConfirm: (ok: boolean) => void;
}

let nextToastId = 1;

export const useFeedback = create<FeedbackState>((set, get) => ({
  toasts: [],
  confirm: null,

  notify: (message, kind = "info") => {
    const id = nextToastId++;
    set((state) => ({ toasts: [...state.toasts.slice(-2), { id, message, kind }] }));
    window.setTimeout(() => {
      set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) }));
    }, 4800);
  },

  dismiss: (id) =>
    set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) })),

  askConfirm: (message, options) =>
    new Promise<boolean>((resolve) => {
      const existing = get().confirm;
      if (existing) existing.resolve(false);
      set({
        confirm: {
          message,
          confirmLabel: options?.confirmLabel,
          cancelLabel: options?.cancelLabel,
          danger: options?.danger ?? false,
          resolve,
        },
      });
    }),

  resolveConfirm: (ok) => {
    const pending = get().confirm;
    set({ confirm: null });
    pending?.resolve(ok);
  },
}));

export function notify(message: string, kind: ToastKind = "info"): void {
  useFeedback.getState().notify(message, kind);
}

export function confirmAction(
  message: string,
  options?: { confirmLabel?: string; cancelLabel?: string; danger?: boolean }
): Promise<boolean> {
  return useFeedback.getState().askConfirm(message, options);
}
