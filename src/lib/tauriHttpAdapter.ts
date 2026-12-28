import { fetch as tauriFetch } from "@tauri-apps/plugin-http";
import axios, {
  type AxiosAdapter,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from "axios";

function buildUrl(config: InternalAxiosRequestConfig): string {
  const base = config.baseURL ?? "";
  const path = config.url ?? "";
  const url = path.startsWith("http") ? path : `${base}${path}`;

  if (!config.params) return url;

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(
    config.params as Record<string, unknown>,
  )) {
    if (typeof value === "string") {
      params.set(key, value);
    } else if (typeof value === "number" || typeof value === "boolean") {
      params.set(key, String(value));
    }
  }
  const query = params.toString();
  return query ? `${url}${url.includes("?") ? "&" : "?"}${query}` : url;
}

export const tauriHttpAdapter: AxiosAdapter = async (config) => {
  const url = buildUrl(config);

  const headers: Record<string, string> = {};
  if (config.headers) {
    for (const [key, value] of Object.entries(config.headers.toJSON())) {
      if (typeof value === "string") {
        headers[key] = value;
      } else if (Array.isArray(value)) {
        headers[key] = value.join(", ");
      } else if (typeof value === "number" || typeof value === "boolean") {
        headers[key] = String(value);
      }
    }
  }

  // like in axios itself, the timeout covers the whole request, not just
  // connecting to the server
  const timeoutMs =
    config.timeout && config.timeout > 0 ? config.timeout : undefined;
  const timeoutSignal =
    timeoutMs !== undefined ? AbortSignal.timeout(timeoutMs) : undefined;
  const signals = [
    config.signal as AbortSignal | undefined,
    timeoutSignal,
  ].filter((signal) => signal !== undefined);

  let response: Response;
  let body: string;
  try {
    response = await tauriFetch(url, {
      method: (config.method ?? "get").toUpperCase(),
      headers,
      body: config.data != null ? (config.data as BodyInit) : undefined,
      signal: signals.length > 0 ? AbortSignal.any(signals) : undefined,
    });
    body = await response.text();
  } catch (error) {
    if (timeoutSignal?.aborted) {
      throw new axios.AxiosError(
        `The request timed out after ${(timeoutMs ?? 0) / 1000} seconds.`,
        axios.AxiosError.ETIMEDOUT,
        config,
      );
    }
    throw new axios.AxiosError(
      error instanceof Error ? error.message : String(error),
      axios.AxiosError.ERR_NETWORK,
      config,
    );
  }

  const axiosResponse: AxiosResponse = {
    data: body,
    status: response.status,
    statusText: response.statusText,
    headers: Object.fromEntries(response.headers.entries()),
    config,
    request: null,
  };

  const validateStatus = config.validateStatus ?? ((s) => s >= 200 && s < 300);
  if (!validateStatus(response.status)) {
    throw new axios.AxiosError(
      `Request failed with status code ${response.status}`,
      response.status >= 500
        ? axios.AxiosError.ERR_BAD_RESPONSE
        : axios.AxiosError.ERR_BAD_REQUEST,
      config,
      null,
      axiosResponse,
    );
  }

  if ((config.responseType ?? "json") === "json" && body.length > 0) {
    try {
      axiosResponse.data = JSON.parse(body) as unknown;
    } catch (error) {
      throw new axios.AxiosError(
        error instanceof Error ? error.message : "Invalid JSON response",
        axios.AxiosError.ERR_BAD_RESPONSE,
        config,
        null,
        axiosResponse,
      );
    }
  }

  return axiosResponse;
};
