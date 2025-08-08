import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
export async function startServer(server) {
    const transport = new StdioServerTransport();
    await server.connect(transport);
    process.on("SIGINT", () => process.exit(0));
}
