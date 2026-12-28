import { Container, injected } from "brandi";
import { AnimeService } from "./anime/animeService";
import { DEFAULT_MAX_CONCURRENT_DOWNLOADS, StoreService } from "./storeService";
import { NyaaService } from "./nyaaService";
import { initSession, setSessionPaused } from "@/lib/tauri";
import { TorrentService } from "./torrentService";
import { CacheService } from "./cacheService";
import { MalService } from "./malService";
import { TOKENS } from "./tokens";

injected(AnimeService, TOKENS.storeService);
injected(
  MalService,
  TOKENS.storeService,
  TOKENS.animeService,
  TOKENS.cacheService,
);
injected(NyaaService, TOKENS.storeService);

export const container = new Container();

container.bind(TOKENS.animeService).toInstance(AnimeService).inSingletonScope();
// Bound through a function: Brandi rejects a class whose constructor declares a
// parameter without an `injected` registration, even an optional one.
container
  .bind(TOKENS.storeService)
  .toInstance(() => new StoreService())
  .inSingletonScope();
container.bind(TOKENS.nyaaService).toInstance(NyaaService).inSingletonScope();
container
  .bind(TOKENS.torrentService)
  .toInstance(TorrentService)
  .inSingletonScope();
container.bind(TOKENS.cacheService).toInstance(CacheService).inSingletonScope();
container.bind(TOKENS.malService).toInstance(MalService).inSingletonScope();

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
      userStore.maxConcurrentDownloads ?? DEFAULT_MAX_CONCURRENT_DOWNLOADS,
    );

    // init_session resumes the session, so offline mode has to stop it again
    if (userStore.offlineMode) {
      await setSessionPaused(true);
    }
  });
