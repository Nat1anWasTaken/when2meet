import adapter from "@sveltejs/adapter-cloudflare";
import { vitePreprocess } from "@sveltejs/vite-plugin-svelte";

/** @type {import('@sveltejs/kit').Config} */
const config = {
    // Consult https://svelte.dev/docs/kit/integrations
    // for more information about preprocessors
    preprocess: vitePreprocess(),

    kit: {
        // Cloudflare Pages adapter. Build output goes to `.svelte-kit/cloudflare`.
        // See https://svelte.dev/docs/kit/adapter-cloudflare for more information.
        adapter: adapter(),
        // SvelteKit's form-CSRF check rejects any form-encoded POST whose Origin is not
        // this site, including requests with no Origin at all. OAuth token requests are
        // server-to-server form posts (RFC 6749) from Claude, ChatGPT and Gemini, so the
        // check blocked every token exchange in production. This app has no form
        // actions; remote functions keep their own same-origin check, and Better Auth
        // checks the origin of cookie-authenticated requests itself.
        csrf: {
            trustedOrigins: ["*"]
        },
        experimental: {
            remoteFunctions: true
        },
        alias: {
            $i18n: "src/lib/paraglide/messages.js"
        }
    },

    compilerOptions: {
        experimental: {
            async: true
        }
    },

    ssr: {
        noExternal: ["@takumi-rs/wasm"]
    }
};

export default config;
