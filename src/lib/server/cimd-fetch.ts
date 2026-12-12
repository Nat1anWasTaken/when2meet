import { isPublicRoutableHost } from "@better-auth/core/utils/host";
import type { LookupAddress } from "node:dns";
import { lookup } from "node:dns/promises";
import { request, type RequestOptions } from "node:https";
import { isIP } from "node:net";
import { Readable } from "node:stream";

const BODY_FORBIDDEN_RESPONSE_STATUSES = new Set([204, 205, 304]);

/** Grant types this authorization server implements (see its grant_types_supported). */
const SUPPORTED_GRANT_TYPES = new Set(["authorization_code", "refresh_token"]);
/**
 * This transport also fetches client JWKS. Better Auth caps metadata documents at
 * 5 KiB and JWKS at 64 KiB and enforces both itself, so buffer up to the larger.
 */
const MAX_BUFFERED_BYTES = 64 * 1024;

/**
 * Drops grant types this server does not implement from a metadata document.
 *
 * ChatGPT's CIMD document also lists `urn:ietf:params:oauth:grant-type:jwt-bearer`.
 * Better Auth rejects the whole document over any unsupported grant type, so
 * ChatGPT could never sign in. RFC 7591 lets a server ignore metadata values it
 * does not support; nothing else in the document is changed.
 */
export function withSupportedGrantTypes(bodyText: string): string {
    let document: unknown;
    try {
        document = JSON.parse(bodyText);
    } catch {
        return bodyText;
    }
    if (
        typeof document !== "object" ||
        document === null ||
        !Array.isArray((document as { grant_types?: unknown }).grant_types)
    ) {
        return bodyText;
    }
    const metadata = document as { grant_types: unknown[] };
    const grantTypes = metadata.grant_types.filter(
        (grantType) => typeof grantType === "string" && SUPPORTED_GRANT_TYPES.has(grantType)
    );
    if (grantTypes.length === metadata.grant_types.length) return bodyText;
    return JSON.stringify({ ...metadata, grant_types: grantTypes });
}

async function readAtMost(stream: Readable, maxBytes: number) {
    const chunks: Buffer[] = [];
    let total = 0;
    for await (const chunk of stream) {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        chunks.push(buffer);
        total += buffer.byteLength;
        if (total > maxBytes) {
            stream.destroy();
            break;
        }
    }
    return Buffer.concat(chunks);
}

type LookupCallback = (
    error: NodeJS.ErrnoException | null,
    address: string | LookupAddress[],
    family?: number
) => void;

function responseHeaders(headers: Record<string, string | string[] | undefined>) {
    const result = new Headers();
    for (const [name, value] of Object.entries(headers)) {
        if (Array.isArray(value)) for (const item of value) result.append(name, item);
        else if (value !== undefined) result.append(name, value);
    }
    return result;
}

/**
 * Answers a socket's DNS lookup with one address that was already validated.
 *
 * Node 20+ enables `autoSelectFamily` by default and then calls `lookup` with
 * `{ all: true }`, expecting an array of addresses. `@better-auth/cimd/node`
 * 1.7.1 always answers with a single `(address, family)` pair, which Node reads
 * as `undefined` ("Invalid IP address: undefined"), so every CIMD fetch fails.
 */
export function pinnedLookup(pinned: LookupAddress) {
    return (_hostname: string, options: { all?: boolean }, callback: LookupCallback) => {
        if (options?.all) callback(null, [pinned]);
        else callback(null, pinned.address, pinned.family);
    };
}

/**
 * CIMD metadata transport: the same SSRF protections as
 * `@better-auth/cimd/node` (HTTPS only, every DNS answer must be public-routable,
 * the connection is pinned to a checked address, redirects are never followed),
 * with a `lookup` that works under Node's default `autoSelectFamily`, and
 * unsupported grant types removed from the returned document.
 */
export const fetchClientMetadataResource = async (
    input: RequestInfo | URL,
    init?: RequestInit
): Promise<Response> => {
    const webRequest = new Request(input, init);
    const url = new URL(webRequest.url);
    if (url.protocol !== "https:") throw new TypeError("CIMD transport requires an HTTPS URL");
    if (webRequest.method !== "GET" && webRequest.method !== "HEAD") {
        throw new TypeError("CIMD transport supports only GET and HEAD");
    }

    const addresses = await lookup(url.hostname, { all: true, verbatim: true });
    if (addresses.length === 0) throw new TypeError("metadata hostname returned no DNS addresses");
    for (const result of addresses) {
        if (!isPublicRoutableHost(result.address)) {
            throw new TypeError("metadata hostname must resolve only to public-routable addresses");
        }
    }
    const pinned = addresses[0];
    const headers: Record<string, string> = Object.fromEntries(webRequest.headers.entries());
    headers.host = url.host;
    const signal = init?.signal ?? undefined;

    return new Promise((resolve, reject) => {
        const options: RequestOptions = {
            agent: false,
            headers,
            method: webRequest.method,
            servername: isIP(url.hostname.replace(/^\[|\]$/g, "")) === 0 ? url.hostname : undefined,
            signal,
            lookup: pinnedLookup(pinned) as RequestOptions["lookup"]
        };
        const outgoing = request(url, options, (response) => {
            const status = response.statusCode ?? 500;
            const headers = responseHeaders(response.headers);
            const init = { headers, status, statusText: response.statusMessage };
            if (webRequest.method === "HEAD" || BODY_FORBIDDEN_RESPONSE_STATUSES.has(status)) {
                response.resume();
                resolve(new Response(null, init));
                return;
            }
            if (status !== 200) {
                resolve(new Response(Readable.toWeb(response) as ReadableStream<Uint8Array>, init));
                return;
            }
            readAtMost(response, MAX_BUFFERED_BYTES).then((bytes) => {
                // An oversized body is passed through truncated-but-still-oversized so
                // Better Auth rejects it with its own size error.
                const body =
                    bytes.byteLength > MAX_BUFFERED_BYTES
                        ? bytes
                        : withSupportedGrantTypes(bytes.toString("utf8"));
                headers.delete("content-length");
                resolve(new Response(body, init));
            }, reject);
        });
        outgoing.once("error", reject);
        outgoing.end();
    });
};
