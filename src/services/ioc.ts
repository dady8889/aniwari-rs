import { Container, token } from "brandi";
import { JikanService } from "./jikanService";
import { StoreService } from "./storeService";

export const TOKENS = {
  jikanService: token<JikanService>("jikanClient"),
  storeService: token<StoreService>("storeService"),
};

export const container = new Container();

container.bind(TOKENS.jikanService).toInstance(JikanService).inSingletonScope();
container.bind(TOKENS.storeService).toInstance(StoreService).inSingletonScope();
