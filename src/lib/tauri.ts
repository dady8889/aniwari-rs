import { invoke } from "@tauri-apps/api/core";
import { AsyncResult, Result } from "typescript-result";
import { error } from "@tauri-apps/plugin-log";

export interface TorrentFileInfo {
  name: string;
  path: string;
  size: number;
  info_hash: string;
}

export const getTorrentInfo = (
  magnetUri: string,
): AsyncResult<TorrentFileInfo[], Error> => {
  const promise: Promise<TorrentFileInfo[]> = invoke("get_torrent_info", {
    magnetUri,
  }).then(
    (res) => res as TorrentFileInfo[],
    (err) => {
      void error(JSON.stringify(err));
      console.error(err);
      throw new Error("Failed to get torrent info.", {
        cause: err,
      });
    },
  );

  return Result.fromAsyncCatching(promise);
};

export const getVideoFolder = (
  subpath?: string,
): AsyncResult<string, Error> => {
  const promise: Promise<string> = invoke("get_video_folder", {
    subpath: subpath ?? "",
  }).then(
    (res) => res as string,
    (err) => {
      void error(JSON.stringify(err));
      console.error(err);
      throw new Error(`Failed to get video folder: ${err}`);
    },
  );

  return Result.fromAsyncCatching(promise);
};
