import type { DownloadEvent } from "@tauri-apps/plugin-updater";

/** The parts of the updater plugin's `Update` that are used. */
export interface AvailableUpdate {
  version: string;
  download(onEvent?: (event: DownloadEvent) => void): Promise<void>;
  install(): Promise<void>;
}

export type UpdateState =
  | { status: "idle" }
  /** `progress` is 0 to 1, or undefined if the size is not known. */
  | { status: "downloading"; progress?: number }
  | { status: "installing" };

interface UpdateActions {
  check: () => Promise<AvailableUpdate | null>;
  closeSession: () => Promise<void>;
  restartApp: () => Promise<void>;
}

const IDLE: UpdateState = { status: "idle" };

/**
 * Finds and installs new versions of the app.
 *
 * The state lives here and not in a component, because the update goes on when
 * the user leaves the page that started it.
 */
export class UpdateService {
  private _state: UpdateState = IDLE;
  private _listeners = new Set<() => void>();

  constructor(private _actions: UpdateActions) {}

  /** Resolves to null if the app is up to date. */
  check = (): Promise<AvailableUpdate | null> => this._actions.check();

  getState = (): UpdateState => this._state;

  subscribe = (listener: () => void) => {
    this._listeners.add(listener);
    return () => {
      this._listeners.delete(listener);
    };
  };

  /**
   * Downloads the update and replaces the app with it, then starts the new
   * version. On Windows the installer closes and starts the app by itself.
   */
  install = async (update: AvailableUpdate): Promise<void> => {
    if (this._state.status !== "idle") return;

    this.setState({ status: "downloading" });
    try {
      await this.download(update);
      this.setState({ status: "installing" });
      await this._actions.closeSession();
    } catch (e) {
      this.setState(IDLE);
      throw e;
    }

    try {
      await update.install();
    } catch (e) {
      console.error("[update] could not install the update, restarting", e);
    }

    // Even after a failure: the torrent session is closed and the updater may
    // have hidden the window already, so the app is of no use until then.
    await this._actions.restartApp();
  };

  private async download(update: AvailableUpdate) {
    let total: number | undefined;
    let downloaded = 0;

    await update.download((event) => {
      if (event.event === "Started") {
        total = event.data.contentLength;
      } else if (event.event === "Progress") {
        downloaded += event.data.chunkLength;
        this.setState({
          status: "downloading",
          progress: total ? Math.min(downloaded / total, 1) : undefined,
        });
      }
    });
  }

  private setState(state: UpdateState) {
    this._state = state;
    this._listeners.forEach((listener) => listener());
  }
}
