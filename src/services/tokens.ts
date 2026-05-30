import { token } from "brandi";
import { JikanService } from "./jikanService";
import { NyaaService } from "./nyaaService";
import { StoreService } from "./storeService";
import { TorrentService } from "./torrentService";
import { CacheService } from "./cacheService";

export const TOKENS = {
  jikanService: token<JikanService>("jikanClient"),
  storeService: token<StoreService>("storeService"),
  nyaaService: token<NyaaService>("nyaaService"),
  torrentService: token<TorrentService>("torrentService"),
  cacheService: token<CacheService>("cacheService"),
};
