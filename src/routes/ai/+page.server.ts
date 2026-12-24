import { MCP_RESOURCE_URL } from "$lib/auth";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = () => ({ mcpUrl: MCP_RESOURCE_URL });
