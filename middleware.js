// Human vs computer routing. The same root URL serves two experiences:
//  • AI agents / bots / JSON clients -> the agent view (/agent HTML, or /api/agent/v1 JSON)
//  • Humans in a browser            -> the styled admin app (/admin, or /login)
import { NextResponse } from 'next/server';

const AGENT_UA = /(bot|crawler|spider|gptbot|chatgpt|oai-searchbot|claude|anthropic|perplexity|cohere|google-extended|bytespider|ccbot|amazonbot|applebot-extended|meta-externalagent|diffbot|youbot|python-requests|httpx|aiohttp|curl|wget|node-fetch|axios|undici|go-http-client|okhttp|playwright|puppeteer|headless|langchain|llamaindex|mcp)/i;

export function middleware(req) {
  const { pathname } = req.nextUrl;
  const ua = req.headers.get('user-agent') || '';
  const accept = req.headers.get('accept') || '';
  const forced = req.nextUrl.searchParams.get('view'); // ?view=agent | ?view=human
  const wantsJson = accept.includes('application/json') && !accept.includes('text/html');
  const isAgent = forced ? forced === 'agent' : AGENT_UA.test(ua) || wantsJson;

  if (pathname === '/') {
    if (isAgent) return NextResponse.rewrite(new URL(wantsJson ? '/api/agent/v1' : '/agent', req.url), { headers: { 'x-served-for': 'agent', vary: 'User-Agent, Accept' } });
    return NextResponse.redirect(new URL(req.cookies.get('session') ? '/admin' : '/login', req.url));
  }
  if (pathname.startsWith('/admin') && !req.cookies.get('session')) {
    if (isAgent) return NextResponse.redirect(new URL('/agent', req.url));
    return NextResponse.redirect(new URL('/login', req.url));
  }
  const res = NextResponse.next();
  res.headers.set('x-served-for', pathname.startsWith('/agent') || pathname.startsWith('/api/agent') || pathname.startsWith('/api/mcp') ? 'agent' : 'human');
  return res;
}

export const config = { matcher: ['/', '/admin/:path*', '/agent/:path*', '/login'] };
