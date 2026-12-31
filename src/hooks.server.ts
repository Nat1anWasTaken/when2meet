import { sequence } from "@sveltejs/kit/hooks";
import type { Handle } from "@sveltejs/kit";
import { paraglideMiddleware } from "$lib/paraglide/server";
import { auth, MCP_RESOURCE_URL } from "$lib/auth";
import { svelteKitHandler } from "better-auth/svelte-kit";
import { building } from "$app/environment";
import { createRequestDatabase, runWithDatabase } from "$lib/server/db";

const AUTHORIZE_PATH = "/api/auth/oauth2/authorize";

const originalHandle: Handle = async ({ event, resolve }) => {
    // This authorization server protects a single resource (/mcp). Some MCP clients,
    // such as Gemini, omit the RFC 8707 `resource` parameter; without it the token
    // would not be audience-bound to /mcp and the MCP endpoint would reject it.
    if (
        event.request.method === "GET" &&
        event.url.pathname === AUTHORIZE_PATH &&
        !event.url.searchParams.has("resource")
    ) {
        const url = new URL(event.url);
        url.searchParams.set("resource", MCP_RESOURCE_URL);
        return new Response(null, { status: 302, headers: { location: url.toString() } });
    }

    // The issuer lives at /api/auth, so RFC 8414 metadata is at the path-inserted URL.
    // Some clients only probe the origin root; serve the same document there too.
    if (
        event.request.method === "GET" &&
        (event.url.pathname === "/.well-known/oauth-authorization-server" ||
            event.url.pathname === "/.well-known/openid-configuration")
    ) {
        const url = new URL(
            event.url.pathname === "/.well-known/openid-configuration"
                ? "/api/auth/.well-known/openid-configuration"
                : "/.well-known/oauth-authorization-server/api/auth",
            event.url
        );
        return auth.handler(new Request(url, { headers: event.request.headers }));
    }

    if (
        event.url.pathname.startsWith("/.well-known/oauth-") ||
        event.url.pathname.startsWith("/.well-known/openid-configuration") ||
        event.url.pathname.startsWith("/api/auth/.well-known/")
    ) {
        return auth.handler(event.request);
    }

    return svelteKitHandler({ event, resolve, auth, building });
};

const handleParaglide: Handle = ({ event, resolve }) =>
    paraglideMiddleware(event.request, ({ request, locale }) => {
        event.request = request;

        return resolve(event, {
            transformPageChunk: ({ html }) => html.replace("%paraglide.lang%", locale)
        });
    });

const handleDatabase: Handle = async ({ event, resolve }) => {
    const connection = createRequestDatabase(event.platform);

    try {
        return await runWithDatabase(connection.db, () => resolve(event));
    } finally {
        const closing = connection.close().catch((error) => {
            console.error("Failed to close database connection", error);
        });

        if (event.platform?.ctx) {
            event.platform.ctx.waitUntil(closing);
        } else {
            await closing;
        }
    }
};

export const handle = sequence(handleDatabase, originalHandle, handleParaglide);
