import './globals.css';
export const metadata = {
  title: 'Blackberrys Admin · Agentic Inventory',
  description: 'Admin-only inventory system with prompt CRUD, dashboards, agent JSON API and MCP server.',
  alternates: { types: { 'application/json': '/api/agent/v1' } },
  robots: { index: false },
};
export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head><link rel="alternate" type="text/html" href="/agent" title="Agent view (plain HTML for AI agents)" /></head>
      <body>{children}</body>
    </html>
  );
}
