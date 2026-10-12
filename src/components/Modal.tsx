import { useEffect, useRef, type ReactNode } from "react";


interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

export default function Modal({ title, onClose, children }: ModalProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (ref.current && !ref.current.contains(event.target as Node)) onClose();
      }}
    >
      <div className="modal-panel" ref={ref} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="btn ghost modal-close" onClick={onClose} aria-label="Close">
            Esc
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
