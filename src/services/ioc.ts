import { Container } from "brandi";
import { JikanService } from "./jikanService";
import { StoreService } from "./storeService";
import { NyaaService } from "./nyaaService";
import { initSession } from "@/lib/tauri";
import { TorrentService } from "./torrentService";
import { TOKENS } from "./tokens";

export const container = new Container();

container.bind(TOKENS.jikanService).toInstance(JikanService).inSingletonScope();
container.bind(TOKENS.storeService).toInstance(StoreService).inSingletonScope();
container.bind(TOKENS.nyaaService).toInstance(NyaaService).inSingletonScope();
container
  .bind(TOKENS.torrentService)
  .toInstance(TorrentService)
  .inSingletonScope();

await container
  .get(TOKENS.storeService)
  .init()
  .then(async (storeService) => {
    const vaultPath = (await storeService.getUserStore())?.vaultPath;
    if (!vaultPath) {
      throw new Error("Vault path is not set.");
    }

    await initSession(vaultPath);
  });
