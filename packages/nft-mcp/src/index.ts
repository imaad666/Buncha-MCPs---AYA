
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { startServer } from "@aya/shared/mcp-helpers";
import { loadJsonConfig } from "@aya/shared/config";
import { requirePaymentOrGate } from "@aya/shared/payments";

const server = new McpServer({ name: "nft-mcp", version: "0.1.0" });
const nftCfg = loadJsonConfig("nft.json", { defaultMarketplace: "saucerswap-nft", marketplaces: {} });

// Cast to any to avoid strict overload friction; runtime behavior matches other servers
(server as any).tool(
  {
    name: "nft_buy_plan",
    description: "Create a plan to buy an NFT on a given chain/market",
    inputSchema: z.object({
      chain: z.string(),
      marketplace: z.string().optional(),
      collection: z.string(),
      tokenId: z.string(),
      maxPrice: z.string(),
      paymentTxHash: z.string().optional()
    })
  },
  requirePaymentOrGate(
    "nft_buy_plan",
    async (args: any) => {
      const marketplace = args.marketplace ?? nftCfg.defaultMarketplace;
      return { content: [{ type: "json", json: { plan: "buy", ...args, marketplace } }] };
    }
  )
);

await startServer(server);
