import { Container, token } from "brandi";
import { JikanService } from "./jikanService";

export const TOKENS = {
  jikanService: token<JikanService>("jikanClient"),
};

export const container = new Container();

container.bind(TOKENS.jikanService).toInstance(JikanService).inSingletonScope();
