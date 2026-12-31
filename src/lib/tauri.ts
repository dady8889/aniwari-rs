import { invoke } from "@tauri-apps/api/core";
import { AsyncResult, Result } from "typescript-result";

const sanitiseLength = (str: string) => str.substring(0, 15);

export const TAURI_EVENTS = { torrentStatus: "torrent-status" };

export type TorrentState =
  | "checking_files"
  | "downloading_metadata"
  | "downloading"
  | "finished"
  | "seeding"
  | "checking_resume_data"
  | "unknown";

export interface FileProgressEvent {
  path: string;
  progress: number;
  /** libtorrent's 0 to 7, where 0 means that the file is skipped. */
  priority: number;
}

export interface TorrentStatusEvent {
  info_hash: string;
  name: string;
  progress: number;
  state: TorrentState;
  paused: boolean;
  seed_ratio: number;
  file_progress: FileProgressEvent[];
}

export interface TorrentFileInfo {
  /** Position of the file in the torrent; the list may be sorted otherwise. */
  index: number;
  name: string;
  path: string;
  size: number;
  info_hash: string;
}

export interface AniwariError {
  message: string;
  cause?: string;
  kind: "generic" | "operationCancelled";
}

export const initGetTorrentInfo = async (
  magnetUri: string,
  vaultPath: string,
  animeId: number,
  animeTitle: string,
): Promise<number> => {
  return await invoke("init_get_torrent_info", {
    magnet_uri: magnetUri,
    vault_path: vaultPath,
    anime_id: animeId,
    anime_title: sanitiseLength(animeTitle),
  }).then(
    (res) => res as number,
    (err: AniwariError) => {
      console.error(err);
      throw new Error("Failed to init torrent info.", {
        cause: err,
      });
    },
  );
};

export const executeGetTorrentInfo = (
  rid: number,
): AsyncResult<TorrentFileInfo[], Error> => {
  const promise: Promise<TorrentFileInfo[]> = invoke(
    "execute_get_torrent_info",
    {
      rid,
    },
  ).then(
    (res) => res as TorrentFileInfo[],
    (err: AniwariError) => {
      console.error(err);
      throw new Error("Failed to execute torrent info.", {
        cause: err,
      });
    },
  );

  return Result.fromAsyncCatching(promise);
};

export const cancelGetTorrentInfo = (rid: number): AsyncResult<void, Error> => {
  const promise: Promise<void> = invoke("cancel_get_torrent_info", {
    rid,
  }).then(undefined, (err: AniwariError) => {
    console.error(err);
    throw new Error("Failed to cancel get_torrent_info.", {
      cause: err,
    });
  });

  return Result.fromAsyncCatching(promise);
};

export const getVideoFolder = (
  subpath?: string,
): AsyncResult<string, Error> => {
  const promise: Promise<string> = invoke("get_video_folder", {
    subpath: subpath ?? "",
  }).then(
    (res) => res as string,
    (err: AniwariError) => {
      console.error(err);
      throw new Error("Failed to get video folder.", {
        cause: err,
      });
    },
  );

  return Result.fromAsyncCatching(promise);
};

export interface FileSelection {
  /** Indexes of the files to download; the others are skipped. */
  wanted: number[];
  /** Number of files in the torrent. */
  file_count: number;
  /**
   * Whether to also skip the other files of a torrent that is already being
   * downloaded. They may belong to other Episodes, so only a Batch does it.
   */
  skip_others: boolean;
}

export const beginDownload = (
  magnetUri: string,
  vaultPath: string,
  animeId: number,
  animeTitle: string,
  files: FileSelection,
): AsyncResult<void, Error> => {
  const promise: Promise<void> = invoke("begin_download", {
    magnet_uri: magnetUri,
    vault_path: vaultPath,
    anime_id: animeId,
    anime_title: sanitiseLength(animeTitle),
    files,
  }).then(undefined, (err: AniwariError) => {
    console.error(err);
    throw new Error("Failed to begin torrent download.", {
      cause: err,
    });
  });

  return Result.fromAsyncCatching(promise);
};

export const initSession = (
  vaultPath: string,
  uploadRateLimit: number,
  downloadRateLimit: number,
  maxConcurrentDownloads: number,
): AsyncResult<void, Error> => {
  const promise: Promise<void> = invoke("init_session", {
    vault_path: vaultPath,
    upload_rate_limit: uploadRateLimit,
    download_rate_limit: downloadRateLimit,
    max_concurrent_downloads: maxConcurrentDownloads,
  }).then(undefined, (err: AniwariError) => {
    console.error(err);
    throw new Error("Failed to init torrent session.", {
      cause: err,
    });
  });

  return Result.fromAsyncCatching(promise);
};

export const setSessionPaused = (
  paused: boolean,
): AsyncResult<void, Error> => {
  const promise: Promise<void> = invoke("set_session_paused", {
    paused,
  }).then(undefined, (err: AniwariError) => {
    console.error(err);
    throw new Error("Failed to change the torrent session state.", {
      cause: err,
    });
  });

  return Result.fromAsyncCatching(promise);
};

/** Saves the torrents, so that the app can be replaced by an update. */
export const closeSession = (): AsyncResult<void, Error> => {
  const promise: Promise<void> = invoke("close_session").then(
    undefined,
    (err: AniwariError) => {
      console.error(err);
      throw new Error("Failed to close the torrent session.", {
        cause: err,
      });
    },
  );

  return Result.fromAsyncCatching(promise);
};

export const restartApp = (): Promise<void> => invoke("restart_app");

export const cancelDownload = (
  infoHash: string,
  deleteFiles: boolean,
): AsyncResult<void, Error> => {
  const promise: Promise<void> = invoke("cancel_download", {
    info_hash: infoHash,
    delete_files: deleteFiles,
  }).then(undefined, (err: AniwariError) => {
    console.error(err);
    throw new Error("Failed to cancel torrent download.", {
      cause: err,
    });
  });

  return Result.fromAsyncCatching(promise);
};

export const removeTorrentData = (
  infoHash: string,
  vaultPath: string,
  animeId: number,
  animeTitle: string,
  relativePath: string,
): AsyncResult<void, Error> => {
  const promise: Promise<void> = invoke("remove_torrent_data", {
    info_hash: infoHash,
    vault_path: vaultPath,
    anime_id: animeId,
    anime_title: sanitiseLength(animeTitle),
    relative_path: relativePath,
  }).then(undefined, (err: AniwariError) => {
    console.error(err);
    throw new Error("Failed to remove torrent data.", {
      cause: err,
    });
  });

  return Result.fromAsyncCatching(promise);
};

export const openAnime = (
  vaultPath: string,
  animeId: number,
  animeTitle: string,
  relativePath: string,
): AsyncResult<void, Error> => {
  const promise: Promise<void> = invoke("open_anime", {
    vault_path: vaultPath,
    anime_id: animeId,
    anime_title: sanitiseLength(animeTitle),
    relative_path: relativePath,
  }).then(undefined, (err: AniwariError) => {
    console.error(err);
    throw new Error(err.message, {
      cause: err,
    });
  });

  return Result.fromAsyncCatching(promise);
};

/** Plays a file that is still being downloaded. */
export const streamAnime = (
  infoHash: string,
  relativePath: string,
  playerPath?: string,
): AsyncResult<void, Error> => {
  const promise: Promise<void> = invoke("stream_anime", {
    info_hash: infoHash,
    relative_path: relativePath,
    player_path: playerPath,
  }).then(undefined, (err: AniwariError) => {
    console.error(err);
    // the message tells the user what to do, e.g. to choose another player
    throw new Error(err.message, {
      cause: err,
    });
  });

  return Result.fromAsyncCatching(promise);
};

/** Whether the anime has a folder in the vault; false if it is not known. */
export const hasAnimeFolder = async (
  vaultPath: string,
  animeId: number,
  animeTitle: string,
): Promise<boolean> => {
  return await invoke("has_anime_folder", {
    vault_path: vaultPath,
    anime_id: animeId,
    anime_title: sanitiseLength(animeTitle),
  }).then(
    (res) => res as boolean,
    (err: AniwariError) => {
      console.error(err);
      return false;
    },
  );
};

export const openLogFolder = (): AsyncResult<void, Error> => {
  const promise: Promise<void> = invoke("open_log_folder").then(
    undefined,
    (err: AniwariError) => {
      console.error(err);
      throw new Error("Failed to open the log folder.", {
        cause: err,
      });
    },
  );

  return Result.fromAsyncCatching(promise);
};

/** Resolves to false if the anime has no folder. */
export const openAnimeFolder = (
  vaultPath: string,
  animeId: number,
  animeTitle: string,
): AsyncResult<boolean, Error> => {
  const promise: Promise<boolean> = invoke("open_anime_folder", {
    vault_path: vaultPath,
    anime_id: animeId,
    anime_title: sanitiseLength(animeTitle),
  }).then(
    (res) => res as boolean,
    (err: AniwariError) => {
      console.error(err);
      throw new Error("Failed to open the anime folder.", {
        cause: err,
      });
    },
  );

  return Result.fromAsyncCatching(promise);
};

export const pauseTorrent = (infoHash: string): AsyncResult<void, Error> => {
  const promise: Promise<void> = invoke("pause_torrent", {
    info_hash: infoHash,
  }).then(undefined, (err: AniwariError) => {
    console.error(err);
    throw new Error("Failed to pause torrent.", {
      cause: err,
    });
  });

  return Result.fromAsyncCatching(promise);
};

export const resumeTorrent = (infoHash: string): AsyncResult<void, Error> => {
  const promise: Promise<void> = invoke("resume_torrent", {
    info_hash: infoHash,
  }).then(undefined, (err: AniwariError) => {
    console.error(err);
    throw new Error("Failed to resume torrent.", {
      cause: err,
    });
  });

  return Result.fromAsyncCatching(promise);
};

/** `fileIndex` is the position of the file in the torrent's `file_progress`. */
export const setFilePriority = (
  infoHash: string,
  fileIndex: number,
  priority: number,
): AsyncResult<void, Error> => {
  const promise: Promise<void> = invoke("set_file_priority", {
    info_hash: infoHash,
    file_index: fileIndex,
    priority,
  }).then(undefined, (err: AniwariError) => {
    console.error(err);
    throw new Error("Failed to set the file priority.", {
      cause: err,
    });
  });

  return Result.fromAsyncCatching(promise);
};

export interface MalCredentials {
  mal_session_id: string;
  csrf_token: string;
  username: string;
}

export interface MalSessionInfo {
  csrf_token: string;
  username: string;
}

export interface MalAnimeEntry {
  status: number;
  num_watched_episodes: number;
  anime_id: number;
}

export const MAL_ANIME_STATE = {
  Watching: 1,
  Completed: 2,
  OnHold: 3,
  Dropped: 4,
  PlanToWatch: 6,
  Any: 7,
} as const;

export type MalAnimeState =
  (typeof MAL_ANIME_STATE)[keyof typeof MAL_ANIME_STATE];

export const malLogin = (): AsyncResult<MalCredentials, Error> => {
  const promise: Promise<MalCredentials> = invoke("mal_login").then(
    (res) => res as MalCredentials,
    (err: AniwariError) => {
      console.error(err);
      throw new Error("Failed to login to MyAnimeList.", {
        cause: err,
      });
    },
  );

  return Result.fromAsyncCatching(promise);
};

export const malRefreshSession = (
  sessionId: string,
): AsyncResult<MalSessionInfo, Error> => {
  const promise: Promise<MalSessionInfo> = invoke("mal_refresh_session", {
    session_id: sessionId,
  }).then(
    (res) => res as MalSessionInfo,
    (err: AniwariError) => {
      console.error(err);
      throw new Error("Failed to refresh the MyAnimeList session.", {
        cause: err,
      });
    },
  );

  return Result.fromAsyncCatching(promise);
};

export const malLogout = (): AsyncResult<void, Error> => {
  const promise: Promise<void> = invoke("mal_logout").then(
    undefined,
    (err: AniwariError) => {
      console.error(err);
      throw new Error("Failed to logout from MyAnimeList.", {
        cause: err,
      });
    },
  );

  return Result.fromAsyncCatching(promise);
};

export const malGetAnimeList = (
  sessionId: string,
  username: string,
  status: MalAnimeState,
  offset: number,
): AsyncResult<MalAnimeEntry[], Error> => {
  const promise: Promise<MalAnimeEntry[]> = invoke("mal_get_anime_list", {
    session_id: sessionId,
    username,
    status,
    offset,
  }).then(
    (res) => res as MalAnimeEntry[],
    (err: AniwariError) => {
      console.error(err);
      throw new Error("Failed to get the MyAnimeList anime list.", {
        cause: err,
      });
    },
  );

  return Result.fromAsyncCatching(promise);
};

/** Resolves to null when the anime is not on the user's list. */
export const malGetAnimeEntry = (
  sessionId: string,
  username: string,
  animeId: number,
): AsyncResult<MalAnimeEntry | null, Error> => {
  const promise: Promise<MalAnimeEntry | null> = invoke(
    "mal_get_anime_entry",
    {
      session_id: sessionId,
      username,
      anime_id: animeId,
    },
  ).then(
    (res) => res as MalAnimeEntry | null,
    (err: AniwariError) => {
      console.error(err);
      throw new Error("Failed to get the anime entry from MyAnimeList.", {
        cause: err,
      });
    },
  );

  return Result.fromAsyncCatching(promise);
};

export const malSetFinishDate = (
  sessionId: string,
  csrfToken: string,
  username: string,
  animeId: number,
  finishDate: Date,
): AsyncResult<void, Error> => {
  const promise: Promise<void> = invoke("mal_set_finish_date", {
    session_id: sessionId,
    csrf_token: csrfToken,
    username,
    anime_id: animeId,
    finish_date: {
      year: finishDate.getFullYear(),
      month: finishDate.getMonth() + 1,
      day: finishDate.getDate(),
    },
  }).then(undefined, (err: AniwariError) => {
    console.error(err);
    throw new Error("Failed to set the finish date on MyAnimeList.", {
      cause: err,
    });
  });

  return Result.fromAsyncCatching(promise);
};

export const malAddAnime = (
  sessionId: string,
  csrfToken: string,
  username: string,
  animeId: number,
  status: MalAnimeState,
): AsyncResult<void, Error> => {
  const now = new Date();
  const promise: Promise<void> = invoke("mal_add_anime", {
    session_id: sessionId,
    csrf_token: csrfToken,
    username,
    anime_id: animeId,
    status,
    start_date: {
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      day: now.getDate(),
    },
  }).then(undefined, (err: AniwariError) => {
    console.error(err);
    throw new Error("Failed to add the anime on MyAnimeList.", {
      cause: err,
    });
  });

  return Result.fromAsyncCatching(promise);
};

export const malEditAnime = (
  sessionId: string,
  csrfToken: string,
  username: string,
  animeId: number,
  watchedEpisodes: number,
  status: MalAnimeState,
): AsyncResult<boolean, Error> => {
  const promise: Promise<boolean> = invoke("mal_edit_anime", {
    session_id: sessionId,
    csrf_token: csrfToken,
    username,
    anime_id: animeId,
    num_watched_episodes: watchedEpisodes,
    status,
  }).then(
    (res) => res as boolean,
    (err: AniwariError) => {
      console.error(err);
      throw new Error("Failed to edit the anime on MyAnimeList.", {
        cause: err,
      });
    },
  );

  return Result.fromAsyncCatching(promise);
};

export const malDeleteAnime = (
  sessionId: string,
  csrfToken: string,
  username: string,
  animeId: number,
): AsyncResult<void, Error> => {
  const promise: Promise<void> = invoke("mal_delete_anime", {
    session_id: sessionId,
    csrf_token: csrfToken,
    username,
    anime_id: animeId,
  }).then(undefined, (err: AniwariError) => {
    console.error(err);
    throw new Error("Failed to delete the anime on MyAnimeList.", {
      cause: err,
    });
  });

  return Result.fromAsyncCatching(promise);
};

/**
 * Returns the local path of a cached image, downloading it when it is missing
 * and `allowDownload` is set. Returns undefined when the image is neither
 * cached nor downloadable, i.e. in offline mode.
 */
export const cacheImage = async (
  url: string,
  allowDownload: boolean,
): Promise<string | undefined> => {
  return await invoke("cache_image", {
    url,
    allow_download: allowDownload,
  }).then(
    (res) => (res as string | null) ?? undefined,
    (err: AniwariError) => {
      console.error(err);
      return undefined;
    },
  );
};

/**
 * Tells for each file whether it exists, or null if that is not known. Returns
 * undefined when the vault is not available, which says nothing about the files.
 */
export const checkEpisodeFiles = async (
  vaultPath: string,
  files: { malId: number; animeTitle: string; path: string }[],
): Promise<(boolean | null)[] | undefined> => {
  return await invoke("check_episode_files", {
    vault_path: vaultPath,
    files: files.map((file) => ({
      anime_id: file.malId,
      anime_title: sanitiseLength(file.animeTitle),
      relative_path: file.path,
    })),
  }).then(
    (res) => (res as (boolean | null)[] | null) ?? undefined,
    (err: AniwariError) => {
      console.error(err);
      return undefined;
    },
  );
};
