-- events:delete was split out of events:write. OAuth clients registered earlier
-- (via DCR or CIMD) have their allowed scopes fixed at registration, so without
-- this they would get invalid_scope once the MCP challenge requests the new scope.
-- This only widens what a client may request; users still grant it on the consent page.
UPDATE "oauth_client"
SET "scopes" = array_append("scopes", 'events:delete')
WHERE 'events:write' = ANY("scopes")
  AND NOT ('events:delete' = ANY("scopes"));
