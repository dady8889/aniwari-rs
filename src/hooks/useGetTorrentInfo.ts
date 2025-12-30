import {
  initGetTorrentInfo,
  executeGetTorrentInfo,
  TorrentFileInfo,
  cancelGetTorrentInfo,
  AniwariError,
} from "@/lib/tauri";
import { useCallback, useEffect, useRef, useState } from "react";
import { trace } from "@tauri-apps/plugin-log";

export const useGetTorrentInfo = () => {
  const [isFetching, setIsFetching] = useState(false);
  const [error, setError] = useState<Error | undefined>();
  const [itemList, setItemList] = useState<TorrentFileInfo[]>([]);
  const ridRef = useRef<number | null>(null);

  const fetch = useCallback(
    async (
      magnetUri: string,
      vaultPath: string,
      animeId: number,
      animeTitle: string,
    ) => {
      await trace("get_torrent_info: fetch");

      // check for double-fetch
      if (isFetching) {
        await trace("get_torrent_info: skipped");
        return;
      }

      setIsFetching(true);
      setError(undefined);

      // Initialize the operation with magnet URI
      const resourceId = await initGetTorrentInfo(
        magnetUri,
        vaultPath,
        animeId,
        animeTitle,
      );
      await trace(
        `get_torrent_info: fetch: initialized with rid=${resourceId}`,
      );

      ridRef.current = resourceId;

      // Execute the operation
      await executeGetTorrentInfo(resourceId).fold(
        (response) => {
          ridRef.current = null;
          response.sort((a, b) =>
            a.name
              .toLocaleLowerCase()
              .localeCompare(b.name.toLocaleLowerCase()),
          );
          setItemList(response);
          setIsFetching(false);
        },
        (error) => {
          ridRef.current = null;
          setIsFetching(false);
          if ((error.cause as AniwariError)?.kind === "operationCancelled") {
            // Operation was cancelled, do not set error
            setError(undefined);
            return;
          }
          setError(error);
        },
      );
    },
    [ridRef, isFetching],
  );

  const reset = useCallback(() => {
    setItemList([]);
    setIsFetching(false);
    setError(undefined);
  }, []);

  // Cancel the operation when the component unmounts
  useEffect(() => {
    return () => {
      void (async () => {
        await trace("get_torrent_info: unmounting");

        if (ridRef.current) {
          await trace("get_torrent_info: cancelling operation");
          await cancelGetTorrentInfo(ridRef.current);
          await trace("get_torrent_info: cancelled operation");
        }
      })();
    };
  }, []);

  return {
    isFetching,
    error,
    itemList,
    fetch,
    reset,
  };
};
