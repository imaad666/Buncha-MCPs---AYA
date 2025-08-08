
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { ethers } from "ethers";
import { requireEnv } from "@aya/shared/env";
import { startServer } from "@aya/shared/mcp-helpers";
import { requirePaymentOrGate } from "@aya/shared/payments";

const RPC = requireEnv("EVM_RPC_URL");
const PK = requireEnv("EVM_PRIVATE_KEY");
const provider = new ethers.JsonRpcProvider(RPC);
const wallet = new ethers.Wallet(PK, provider);

const erc20Abi = [
  "function balanceOf(address) view returns (uint256)",
  "function decimals() view returns (uint8)",
  "function transfer(address to, uint256 amount) returns (bool)",
  "function approve(address spender,uint256 amount) returns (bool)"
];

const server = new McpServer({ name: "evm-mcp", version: "0.1.0" });

(server as any).tool(
  {
    name: "evm_get_balance",
    description: "Get native balance (wei) for an address",
    inputSchema: z.object({ address: z.string() })
  },
  requirePaymentOrGate(
    "evm_get_balance",
    async (args: any) => {
    const { address } = args;
    const bal = await provider.getBalance(address);
    return { content: [{ type: "json", json: { address, balanceWei: bal.toString() } }] } as any;
    },
    { getPayer: (a: any) => a.address, evmProvider: provider }
  )
);

(server as any).tool(
  {
    name: "evm_transfer_native",
    description: "Send native token (ETH, etc) in wei",
    inputSchema: z.object({
      to: z.string(),
      amountWei: z.string(),
      maxFeePerGas: z.string().optional(),
      maxPriorityFeePerGas: z.string().optional(),
      nonce: z.number().int().optional()
    })
  },
  requirePaymentOrGate(
    "evm_transfer_native",
    async (args: any) => {
    const { to, amountWei, maxFeePerGas, maxPriorityFeePerGas, nonce } = args;
    const tx = await wallet.sendTransaction({
      to,
      value: amountWei,
      ...(maxFeePerGas ? { maxFeePerGas } : {}),
      ...(maxPriorityFeePerGas ? { maxPriorityFeePerGas } : {}),
      ...(typeof nonce === "number" ? { nonce } : {})
    });
    const rcpt = await tx.wait();
    return { content: [{ type: "json", json: { hash: tx.hash, status: rcpt?.status } }] } as any;
    },
    { getPayer: () => wallet.address, getPaymentTxHash: (a: any) => a.paymentTxHash, evmProvider: provider }
  )
);

(server as any).tool(
  {
    name: "evm_erc20_transfer",
    description: "Transfer ERC20 tokens",
    inputSchema: z.object({ token: z.string(), to: z.string(), amount: z.string(), paymentTxHash: z.string().optional() })
  },
  requirePaymentOrGate(
    "evm_erc20_transfer",
    async (args: any) => {
    const { token, to, amount } = args;
    const c = new ethers.Contract(token, erc20Abi, wallet);
    const tx = await c.transfer(to, amount);
    const rcpt = await tx.wait();
    return { content: [{ type: "json", json: { hash: tx.hash, status: rcpt?.status } }] } as any;
    },
    { getPayer: () => wallet.address, getPaymentTxHash: (a: any) => a.paymentTxHash, evmProvider: provider }
  )
);

(server as any).tool(
  {
    name: "evm_erc20_approve",
    description: "Approve ERC20 allowance for spender.",
    inputSchema: z.object({
      token: z.string(),
      spender: z.string(),
      amount: z.string(),
      paymentTxHash: z.string().optional()
    })
  },
  requirePaymentOrGate(
    "evm_erc20_approve",
    async (args: any) => {
    const { token, spender, amount } = args;
    const c = new ethers.Contract(token, erc20Abi, wallet);
    const tx = await c.approve(spender, amount);
    const rcpt = await tx.wait();
    return { content: [{ type: "json", json: { hash: tx.hash, status: rcpt?.status } }] } as any;
    },
    { getPayer: () => wallet.address, getPaymentTxHash: (a: any) => a.paymentTxHash, evmProvider: provider }
  )
);

await startServer(server);
