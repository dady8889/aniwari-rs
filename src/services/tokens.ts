import { token } from "brandi";
import { AnimeService } from "./anime/animeService";
import { NyaaService } from "./nyaaService";
import { StoreService } from "./storeService";
import { TorrentService } from "./torrentService";
import { CacheService } from "./cacheService";
import { MalService } from "./malService";
import { EpisodeFileService } from "./episodeFileService";
import { UpdateService } from "./updateService";

export const TOKENS = {
  animeService: token<AnimeService>("animeService"),
  storeService: token<StoreService>("storeService"),
  nyaaService: token<NyaaService>("nyaaService"),
  torrentService: token<TorrentService>("torrentService"),
  cacheService: token<CacheService>("cacheService"),
  malService: token<MalService>("malService"),
  episodeFileService: token<EpisodeFileService>("episodeFileService"),
  updateService: token<UpdateService>("updateService"),
};
