export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { mcpHandler } from '@mcp/server.js';
export const maxDuration = 60;
export const GET = mcpHandler;
export const POST = mcpHandler;
export const DELETE = mcpHandler;
export const OPTIONS = mcpHandler;
