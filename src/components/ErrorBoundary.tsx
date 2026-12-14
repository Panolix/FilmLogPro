import { Component, type ErrorInfo, type ReactNode } from "react";
import { tGlobal } from "../i18n";
import { flushQueuedWrites } from "../repo";
import { useStore } from "../store";

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("FilmLogPro screen crashed", error, info);
  }

  private retry = (): void => {
    this.setState({ error: null });
    void useStore.getState().reloadData().catch(() => undefined);
  };

  private reload = async (): Promise<void> => {
    await flushQueuedWrites().catch(() => undefined);
    window.location.reload();
  };

  render(): ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <div className="panel crash-panel" role="alert">
        <h2>{tGlobal("Something went wrong")}</h2>
        <p>{tGlobal("The screen crashed, but your vault data is safe on disk.")}</p>
        <pre>{this.state.error.message}</pre>
        <div className="modal-foot">
          <button className="btn" onClick={() => void this.reload()}>
            {tGlobal("Reload app")}
          </button>
          <button className="btn primary" onClick={this.retry}>
            {tGlobal("Try again")}
          </button>
        </div>
      </div>
    );
  }
}
