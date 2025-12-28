import { getTorrentInfo, TorrentFileInfo } from "@/lib/tauri";
import { useCallback, useState } from "react";

export const useGetTorrentInfo = (magnetUri?: string) => {
  const [isFetching, setIsFetching] = useState(false);
  const [error, setError] = useState<Error | undefined>();
  const [itemList, setItemList] = useState<TorrentFileInfo[]>([]);

  const fetch = useCallback(async () => {
    if (isFetching) {
      // disallow double-fetch
      return;
    }
    if (!magnetUri) {
      setIsFetching(false);
      setItemList([]);
      setError(new Error("No magnet URI to fetch"));
      return;
    }
    setIsFetching(true);
    setError(undefined);
    await getTorrentInfo(magnetUri).fold(
      (response) => {
        response.sort((a, b) =>
          a.name.toLocaleLowerCase().localeCompare(b.name.toLocaleLowerCase()),
        );
        setItemList(response);
        setIsFetching(false);
      },
      (error) => {
        setIsFetching(false);
        setError(error);
      },
    );
  }, [magnetUri, isFetching]);

  const reset = useCallback(() => {
    setItemList([]);
    setIsFetching(false);
    setError(undefined);
  }, []);

  return {
    isFetching,
    error,
    itemList,
    fetch,
    reset,
  };
};
