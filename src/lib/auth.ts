import { env } from "$env/dynamic/private";
import { building } from "$app/environment";
import { cimd } from "@better-auth/cimd";
import { fetchClientMetadataResource } from "./server/cimd-fetch";
import { mcp } from "@better-auth/mcp";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { jwt } from "better-auth/plugins";
import { db } from "./server/db";

const {
    BETTER_AUTH_URL = building ? "http://localhost:5173" : "",
    BETTER_AUTH_SECRET = building ? "build-time-only-placeholder-secret-32chars" : "",
    GITHUB_CLIENT_ID = "",
    GITHUB_CLIENT_SECRET = "",
    GOOGLE_CLIENT_ID = "",
    GOOGLE_CLIENT_SECRET = ""
} = env;

if (!BETTER_AUTH_URL) throw new Error("BETTER_AUTH_URL is not set");
if (!BETTER_AUTH_SECRET) throw new Error("BETTER_AUTH_SECRET is not set");

export const MCP_RESOURCE_URL = new URL("/mcp", BETTER_AUTH_URL).toString();

export const MCP_RESOURCE_SCOPES = [
    "events:read",
    "events:write",
    "events:delete",
    "availability:write"
] as const;

export type McpResourceScope = (typeof MCP_RESOURCE_SCOPES)[number];

/** The minimum a token needs to reach /mcp at all; other scopes unlock individual tools. */
export const MCP_REQUIRED_SCOPES = ["events:read"] as const satisfies readonly McpResourceScope[];

function createAuth() {
    return betterAuth({
        baseURL: BETTER_AUTH_URL,
        secret: BETTER_AUTH_SECRET,
        database: drizzleAdapter(db, {
            provider: "pg"
        }),
        rateLimit: {
            storage: "database"
        },
        emailAndPassword: {
            enabled: false
        },
        socialProviders: {
            google: {
                clientId: GOOGLE_CLIENT_ID,
                clientSecret: GOOGLE_CLIENT_SECRET
            },
            github: {
                clientId: GITHUB_CLIENT_ID,
                clientSecret: GITHUB_CLIENT_SECRET
            }
        },
        plugins: [
            jwt(),
            ...(building
                ? []
                : [
                      mcp({
                          loginPage: "/oauth/login",
                          consentPage: "/oauth/consent",
                          resource: MCP_RESOURCE_URL,
                          scopes: ["openid", "profile", "offline_access", ...MCP_RESOURCE_SCOPES],
                          accessTokenExpiresIn: 15 * 60,
                          refreshTokenExpiresIn: 30 * 24 * 60 * 60,
                          refreshTokenReuseInterval: 30,
                          allowDynamicClientRegistration: true,
                          allowUnauthenticatedClientRegistration: true,
                          rateLimit: {
                              register: { window: 60, max: 5 }
                          }
                      }),
                      cimd({
                          fetchClientMetadataResource,
                          metadataProfile: "mcp-2026-07-28"
                      })
                  ])
        ]
    });
}

type Auth = ReturnType<typeof createAuth>;

let authInstance: Auth | undefined;

function getAuth(): Auth {
    authInstance ??= createAuth();
    return authInstance;
}

// Better Auth starts its plugin initialization (which queries the database) eagerly
// when constructed. Construct it lazily so that initialization runs inside the
// first request, where the per-request Cloudflare database client is available.
export const auth: Auth = new Proxy({} as Auth, {
    get(_target, property) {
        const instance = getAuth();
        const value = Reflect.get(instance, property, instance);
        return typeof value === "function" ? value.bind(instance) : value;
    }
});
