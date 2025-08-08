import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { startServer } from "@aya/shared/mcp-helpers";
import { loadJsonConfig } from "@aya/shared/config";
import fetch from "node-fetch";
import { requirePaymentOrGate } from "@aya/shared/payments";
const server = new McpServer({ name: "bridge-mcp", version: "0.1.0" });
const bridgesCfg = loadJsonConfig("bridges.json", { defaultProvider: "hashport", providers: {}, allowlist: {} });
server.tool("bridge_plan_hashport", "Hashport: compute cross-chain bridging plan (routes/steps).", {
    sourceNetwork: z.string(),
    sourceAsset: z.string(),
    targetNetwork: z.string(),
    amount: z.string(),
    recipient: z.string(),
    paymentTxHash: z.string().optional()
}, requirePaymentOrGate("bridge_plan_hashport", async ({ sourceNetwork, sourceAsset, targetNetwork, amount, recipient }) => {
    if (bridgesCfg.defaultProvider !== "hashport") {
        return { content: [{ type: "text", text: "Hashport not configured." }] };
    }
    const base = bridgesCfg.providers?.hashport?.baseUrl;
    if (!base)
        return { content: [{ type: "text", text: "Missing hashport baseUrl in config." }] };
    const url = `${base}/v1/route?sourceNetwork=${encodeURIComponent(sourceNetwork)}&sourceAsset=${encodeURIComponent(sourceAsset)}&targetNetwork=${encodeURIComponent(targetNetwork)}&amount=${encodeURIComponent(amount)}&recipient=${encodeURIComponent(recipient)}`;
    const res = await fetch(url);
    if (!res.ok)
        return { content: [{ type: "text", text: `Hashport route error: ${res.status}` }] };
    const route = await res.json();
    return { content: [{ type: "json", json: { provider: "hashport", route } }] };
}, { getPayer: (_a) => undefined, getPaymentTxHash: (a) => a.paymentTxHash }));
server.tool("bridge_supported", "Return allowlisted assets/chains for safety.", {}, async () => ({ content: [{ type: "json", json: bridgesCfg.allowlist ?? {} }] }));
await startServer(server);
