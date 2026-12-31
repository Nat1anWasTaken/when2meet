import { paraglideVitePlugin } from "@inlang/paraglide-js";
import { sveltekit } from "@sveltejs/kit/vite";
import tailwindcss from "@tailwindcss/vite";
import Icons from "unplugin-icons/vite";
import { defineConfig, type Plugin } from "vite";

const TAKUMI_WASM_MODULE = "@takumi-rs/wasm/takumi_wasm_bg.wasm";
const TAKUMI_WASM_VIRTUAL_ID = "virtual:takumi-wasm";
const RESOLVED_TAKUMI_WASM_VIRTUAL_ID = "\0" + TAKUMI_WASM_VIRTUAL_ID;

/**
 * Cloudflare Workers only allow WebAssembly modules that are bundled by
 * Wrangler, not compiled from bytes fetched at runtime. Vite has no ESM wasm
 * integration, so during the SSR build keep the wasm import external and let
 * Wrangler bundle it. During `vite dev` (Node), fall back to the `?url` asset
 * so local development and tests keep working.
 */
function takumiWasm(command: "build" | "serve"): Plugin {
    return {
        name: "takumi-wasm",
        enforce: "pre",
        resolveId(id, _importer, options) {
            if (id === TAKUMI_WASM_VIRTUAL_ID) {
                return RESOLVED_TAKUMI_WASM_VIRTUAL_ID;
            }

            if (command === "build" && options?.ssr && id === TAKUMI_WASM_MODULE) {
                return { id, external: true };
            }

            return null;
        },
        load(id) {
            if (id !== RESOLVED_TAKUMI_WASM_VIRTUAL_ID) {
                return null;
            }

            if (command === "serve") {
                return `export { default } from "${TAKUMI_WASM_MODULE}?url";`;
            }

            return `import wasm from "${TAKUMI_WASM_MODULE}";\nexport default wasm;`;
        }
    };
}

export default defineConfig(({ command }) => ({
    plugins: [
        takumiWasm(command),
        tailwindcss(),
        sveltekit(),
        Icons({ compiler: "svelte" }),
        paraglideVitePlugin({
            project: "./project.inlang",
            outdir: "./src/lib/paraglide"
        })
    ],
    optimizeDeps: {
        exclude: ["@takumi-rs/wasm"]
    },
    ssr: {
        noExternal: ["@takumi-rs/wasm"]
    }
}));
