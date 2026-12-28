import { toast } from "@/hooks/useToast";
import { getFinishedMessage } from "@/lib/downloadMessage";
import { TOKENS } from "@/services/tokens";
import { useInjection } from "brandi-react";
import { useEffect } from "react";

/** Shows a message on any page of the app when a download finishes. */
export const useDownloadNotifications = () => {
  const torrentService = useInjection(TOKENS.torrentService);
  const storeService = useInjection(TOKENS.storeService);

  useEffect(
    () =>
      torrentService.onDownloadsFinished((downloads) => {
        void getFinishedMessage(downloads, storeService).then(
          ({ title, lines }) =>
            toast({
              title,
              description: lines.map((line, i) => <p key={i}>{line}</p>),
              // nobody is looking, so keep the message until it is closed
              duration: document.hasFocus() ? undefined : Infinity,
            }),
        );
      }),
    [torrentService, storeService],
  );
};
