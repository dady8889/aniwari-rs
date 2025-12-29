import { invoke } from "@tauri-apps/api/core";
import { AsyncResult, Result } from "typescript-result";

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
  });

  return Result.fromAsyncCatching(promise);
};

export const getVideoFolder = (
  subpath?: string,
): AsyncResult<string, Error> => {
  const promise: Promise<string> = invoke("get_video_folder", {
    subpath: subpath ?? "",
  });
  return Result.fromAsyncCatching(promise);
};
