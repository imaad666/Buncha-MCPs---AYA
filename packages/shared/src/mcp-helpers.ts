
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

export async function startServer(server: McpServer) {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  process.on("SIGINT", () => process.exit(0));
}
