import { Container } from "brandi";
import { JikanService } from "./jikanService";
import { StoreService } from "./storeService";
import { NyaaService } from "./nyaaService";
import { initSession } from "@/lib/tauri";
import { TorrentService } from "./torrentService";
import { CacheService } from "./cacheService";
import { TOKENS } from "./tokens";

export const container = new Container();

container.bind(TOKENS.jikanService).toInstance(JikanService).inSingletonScope();
container.bind(TOKENS.storeService).toInstance(StoreService).inSingletonScope();
container.bind(TOKENS.nyaaService).toInstance(NyaaService).inSingletonScope();
container
  .bind(TOKENS.torrentService)
  .toInstance(TorrentService)
  .inSingletonScope();
container.bind(TOKENS.cacheService).toInstance(CacheService).inSingletonScope();

await container.get(TOKENS.cacheService).init();

await container
  .get(TOKENS.storeService)
  .init()
  .then(async (storeService) => {
    const userStore = await storeService.getUserStore();
    if (!userStore) {
      throw new Error("User store is not set.");
    }

    if (!userStore.vaultPath) {
      throw new Error("Vault path is not set.");
    }

    await initSession(
      userStore.vaultPath,
      userStore.maxUploadSpeed ?? 0,
      userStore.maxDownloadSpeed ?? 0,
    );
  });
