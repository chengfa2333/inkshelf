export function createApiClient({
  getState,
  onUnauthorized = () => window.location.reload(),
  defaultTimeout = 20_000,
}) {
  async function apiJson(path, options = {}) {
    const { timeout = defaultTimeout, signal, ...fetchOptions } = options;
    const headers = {
      Accept: "application/json",
      ...(options.headers || {}),
    };
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);
    const abortFromCaller = () => controller.abort();
    if (signal) {
      if (signal.aborted) controller.abort();
      else signal.addEventListener("abort", abortFromCaller, { once: true });
    }

    try {
      const response = await fetch(path, {
        ...fetchOptions,
        headers,
        signal: controller.signal,
      });

      let payload = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }

      if (!response.ok) {
        const error = new Error(payload?.error || `请求失败（${response.status}）`);
        error.status = response.status;
        if (
          response.status === 401 &&
          getState().appStarted &&
          !path.startsWith("/api/auth/")
        ) {
          onUnauthorized();
        }
        throw error;
      }
      return payload;
    } catch (error) {
      if (error?.name === "AbortError" && !signal?.aborted) {
        const timeoutError = new Error("请求超时，请检查网络连接");
        timeoutError.code = "TIMEOUT";
        throw timeoutError;
      }
      throw error;
    } finally {
      clearTimeout(timeoutId);
      signal?.removeEventListener("abort", abortFromCaller);
    }
  }

  function apiPut(path, payload, keepalive = false) {
    return apiJson(path, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive,
    });
  }

  return { apiJson, apiPut };
}
