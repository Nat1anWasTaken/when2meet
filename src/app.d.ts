// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
import "unplugin-icons/types/svelte";

declare global {
    namespace App {
        // interface Error {}
        // interface Locals {}
        // interface PageData {}
        // interface PageState {}
        interface Platform {
            ctx?: {
                waitUntil(promise: Promise<unknown>): void;
            };
            env?: {
                HYPERDRIVE?: {
                    connectionString: string;
                };
            };
        }
    }
}

export {};
