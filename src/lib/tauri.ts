import { invoke } from "@tauri-apps/api/core";
import { AsyncResult, Result } from "typescript-result";
import { error } from "@tauri-apps/plugin-log";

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
      void error(JSON.stringify(err));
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
      void error(JSON.stringify(err));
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
    void error(JSON.stringify(err));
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
      void error(JSON.stringify(err));
      console.error(err);
      throw new Error("Failed to get video folder.", {
        cause: err,
      });
    },
  );

  return Result.fromAsyncCatching(promise);
};

export const beginDownload = (
  magnetUri: string,
  vaultPath: string,
  animeId: number,
  animeTitle: string,
): AsyncResult<void, Error> => {
  const promise: Promise<void> = invoke("begin_download", {
    magnet_uri: magnetUri,
    vault_path: vaultPath,
    anime_id: animeId,
    anime_title: sanitiseLength(animeTitle),
  }).then(undefined, (err: AniwariError) => {
    void error(JSON.stringify(err));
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
): AsyncResult<void, Error> => {
  const promise: Promise<void> = invoke("init_session", {
    vault_path: vaultPath,
    upload_rate_limit: uploadRateLimit,
    download_rate_limit: downloadRateLimit,
  }).then(undefined, (err: AniwariError) => {
    void error(JSON.stringify(err));
    console.error(err);
    throw new Error("Failed to init torrent session.", {
      cause: err,
    });
  });

  return Result.fromAsyncCatching(promise);
};

export const cancelDownload = (
  infoHash: string,
  deleteFiles: boolean,
): AsyncResult<void, Error> => {
  const promise: Promise<void> = invoke("cancel_download", {
    info_hash: infoHash,
    delete_files: deleteFiles,
  }).then(undefined, (err: AniwariError) => {
    void error(JSON.stringify(err));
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
    void error(JSON.stringify(err));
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
    void error(JSON.stringify(err));
    console.error(err);
    throw new Error("Failed to open anime.", {
      cause: err,
    });
  });

  return Result.fromAsyncCatching(promise);
};

export const pauseTorrent = (infoHash: string): AsyncResult<void, Error> => {
  const promise: Promise<void> = invoke("pause_torrent", {
    info_hash: infoHash,
  }).then(undefined, (err: AniwariError) => {
    void error(JSON.stringify(err));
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
    void error(JSON.stringify(err));
    console.error(err);
    throw new Error("Failed to resume torrent.", {
      cause: err,
    });
  });

  return Result.fromAsyncCatching(promise);
};

export const checkEpisodeFile = async (
  vaultPath: string,
  animeId: number,
  animeTitle: string,
  relativePath: string,
): Promise<boolean> => {
  return await invoke("check_episode_file", {
    vault_path: vaultPath,
    anime_id: animeId,
    anime_title: sanitiseLength(animeTitle),
    relative_path: relativePath,
  }).then(
    (res) => res as boolean,
    (err: AniwariError) => {
      void error(JSON.stringify(err));
      console.error(err);
      return false;
    },
  );
};
