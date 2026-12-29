import { Container, injected } from "brandi";
import { AnimeService } from "./anime/animeService";
import { DEFAULT_MAX_CONCURRENT_DOWNLOADS, StoreService } from "./storeService";
import { NyaaService } from "./nyaaService";
import {
  checkEpisodeFiles,
  closeSession,
  initSession,
  restartApp,
  setSessionPaused,
} from "@/lib/tauri";
import { check } from "@tauri-apps/plugin-updater";
import { EpisodeFileService } from "./episodeFileService";
import { TorrentService } from "./torrentService";
import { CacheService } from "./cacheService";
import { MalService } from "./malService";
import { UpdateService } from "./updateService";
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
container
  .bind(TOKENS.episodeFileService)
  .toInstance(
    () =>
      new EpisodeFileService(
        container.get(TOKENS.storeService),
        checkEpisodeFiles,
      ),
  )
  .inSingletonScope();
container
  .bind(TOKENS.updateService)
  .toInstance(
    () =>
      new UpdateService({
        check: () => check(),
        closeSession: () => closeSession().getOrThrow(),
        restartApp,
      }),
  )
  .inSingletonScope();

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
