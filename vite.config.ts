import adapter from "@sveltejs/adapter-static";
import { sveltekit } from "@sveltejs/kit/vite";
import { defineConfig, loadEnv, type ProxyOptions } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const apiProxy: Record<string, string | ProxyOptions> = {};

  if (!env.API_PROXY_TARGET) {
    throw new Error("API_PROXY_TARGET must be configured");
  }

  apiProxy["/api"] = {
    target: env.API_PROXY_TARGET,
    changeOrigin: true
  };
  apiProxy["/vocab-audio"] = {
    target: env.API_PROXY_TARGET,
    changeOrigin: true
  };

  return {
    plugins: [
      sveltekit({
        adapter: adapter({
          fallback: "200.html"
        })
      })
    ],
    server: {
      proxy: mode === "development" ? apiProxy : {}
    },
    preview: {
      proxy: apiProxy
    }
  };
});
