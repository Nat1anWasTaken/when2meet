import { describe, expect, it, vi } from "vitest";
import { pinnedLookup, withSupportedGrantTypes } from "./cimd-fetch";

const pinned = { address: "203.0.113.7", family: 4 };

describe("pinnedLookup", () => {
    it("answers with an address array when Node asks for all addresses", () => {
        const callback = vi.fn();
        pinnedLookup(pinned)("example.com", { all: true }, callback);
        expect(callback).toHaveBeenCalledWith(null, [pinned]);
    });

    it("answers with a single address otherwise", () => {
        const callback = vi.fn();
        pinnedLookup(pinned)("example.com", {}, callback);
        expect(callback).toHaveBeenCalledWith(null, "203.0.113.7", 4);
    });
});

describe("withSupportedGrantTypes", () => {
    it("drops grant types this server does not implement", () => {
        const chatgpt = JSON.stringify({
            client_id: "https://chatgpt.com/oauth/client.json",
            grant_types: [
                "authorization_code",
                "refresh_token",
                "urn:ietf:params:oauth:grant-type:jwt-bearer"
            ],
            token_endpoint_auth_method: "private_key_jwt"
        });
        expect(JSON.parse(withSupportedGrantTypes(chatgpt))).toEqual({
            client_id: "https://chatgpt.com/oauth/client.json",
            grant_types: ["authorization_code", "refresh_token"],
            token_endpoint_auth_method: "private_key_jwt"
        });
    });

    it("returns documents without unsupported grant types or invalid JSON unchanged", () => {
        const claude = '{"client_id":"x","grant_types":["authorization_code","refresh_token"]}';
        expect(withSupportedGrantTypes(claude)).toBe(claude);
        expect(withSupportedGrantTypes("not json")).toBe("not json");
        expect(withSupportedGrantTypes('{"client_id":"x"}')).toBe('{"client_id":"x"}');
    });
});
