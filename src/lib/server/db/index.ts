import { AsyncLocalStorage } from "node:async_hooks";
import { env } from "$env/dynamic/private";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as authSchema from "./auth-schema";
import * as schema from "./schema";

const fullSchema = { ...schema, ...authSchema };

export type Database = PostgresJsDatabase<typeof fullSchema>;

const requestDatabase = new AsyncLocalStorage<Database>();

export function createRequestDatabase(platform?: App.Platform): {
    db: Database;
    close: () => Promise<void>;
} {
    // Hyperdrive handles TLS (including private CAs such as Aiven's) and
    // connection pooling to the origin database. Fall back to DATABASE_URL
    // for local development without a Hyperdrive binding.
    const DATABASE_URL = platform?.env?.HYPERDRIVE?.connectionString ?? env.DATABASE_URL;
    if (!DATABASE_URL) throw new Error("DATABASE_URL is not set");

    // Cloudflare Workers cannot reuse I/O (including database sockets) across
    // requests, so each request gets its own short-lived Postgres client.
    const client = postgres(DATABASE_URL, { max: 5 });
    const database = drizzle(client, { schema: fullSchema });

    return {
        db: database,
        close: () => client.end({ timeout: 5 })
    };
}

export function runWithDatabase<T>(database: Database, callback: () => T): T {
    return requestDatabase.run(database, callback);
}

export const db: Database = new Proxy({} as Database, {
    get(_target, property) {
        const database = requestDatabase.getStore();
        if (!database) {
            throw new Error("Database accessed outside of a request");
        }

        const value = Reflect.get(database, property, database);
        return typeof value === "function" ? value.bind(database) : value;
    }
});
