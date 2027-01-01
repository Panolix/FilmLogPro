import { Component, type ErrorInfo, type ReactNode } from "react";
import { tGlobal } from "../i18n";
import { flushAllWrites } from "../repo";
import { confirmAction } from "../feedback";
import { useStore } from "../store";

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
  retryError: string | null;
}

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, retryError: null };

  static getDerivedStateFromError(error: Error): State {
    return { error, retryError: null };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("FilmLogPro screen crashed", error, info);
  }

  private retry = (): void => {
    this.setState({ retryError: null });
    void useStore
      .getState()
      .reloadData()
      .then(() => this.setState({ error: null, retryError: null }))
      .catch((error: unknown) =>
        this.setState({
          retryError: error instanceof Error ? error.message : String(error),
        })
      );
  };

  private reload = async (): Promise<void> => {
    try {
      await flushAllWrites();
    } catch {
      const reload = await confirmAction(
        `${tGlobal("Changes could not be saved to disk.")} ${tGlobal("Reload anyway and lose those changes?")}`,
        { confirmLabel: tGlobal("Reload anyway"), cancelLabel: tGlobal("Keep editing"), danger: true }
      );
      if (!reload) {
        // Let the user go back to the screen without reloading; if the crash
        // was transient the boundary simply stops showing the crash panel.
        this.setState({ error: null, retryError: null });
        return;
      }
    }
    window.location.reload();
  };

  render(): ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <div className="panel crash-panel" role="alert">
        <h2>{tGlobal("Something went wrong")}</h2>
        <p>{tGlobal("The screen crashed, but your vault data is safe on disk.")}</p>
        <pre>{this.state.error.message}</pre>
        {this.state.retryError && <p role="alert">{this.state.retryError}</p>}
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
