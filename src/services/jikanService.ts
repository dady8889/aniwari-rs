import { BaseURL, JikanClient } from "@dady8889/jikan-ts";
import axios from "axios";
import axiosTauriApiAdapter from "axios-tauri-api-adapter";

class JikanService {
  private _jikanClient;

  constructor() {
    this._jikanClient = new JikanClient({
      enableLogging: true,
      axiosInstanceFactory: () => {
        return axios.create({
          timeout: 30000,
          adapter: axiosTauriApiAdapter,
          baseURL: BaseURL,
          headers: {
            "Content-Type": "application/json",
          },
        });
      },
    });
  }

  client() {
    return this._jikanClient;
  }
}

export default JikanService;
