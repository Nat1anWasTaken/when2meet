import init from "@takumi-rs/wasm";

export async function initTakumiWasm(origin: string): Promise<void> {
    // Keep the wasm import dynamic: SvelteKit evaluates server modules during
    // the build, and Node must not try to link the Workers-only wasm module.
    // Resolved by the `takumi-wasm` plugin in vite.config.ts: a URL asset
    // during `vite dev`, or a WebAssembly.Module import in production for
    // Wrangler.
    const wasm = (await import("virtual:takumi-wasm")).default;

    if (typeof wasm === "string") {
        // Node dev server: wasm-bindgen fetches and instantiates the asset.
        await init(new URL(wasm, origin).toString());
    } else {
        // Cloudflare Workers cannot compile wasm from fetched bytes, so use
        // the module import that Wrangler bundles at deploy time.
        await init({ module_or_path: wasm });
    }
}
