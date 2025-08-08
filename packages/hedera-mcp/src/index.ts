
import {
  Client, AccountId, PrivateKey, Hbar, TransferTransaction, TokenType,
  TokenCreateTransaction, TokenMintTransaction, TokenSupplyType,
  AccountBalanceQuery, TokenAssociateTransaction, AccountAllowanceApproveTransaction
} from "@hashgraph/sdk";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { startServer } from "@aya/shared/mcp-helpers";
import { requireEnv } from "@aya/shared/env";
import { loadJsonConfig } from "@aya/shared/config";
import { Interface, getAddress, JsonRpcProvider, Contract } from "ethers";
import { SAUCER_ABI } from "./abi/saucerswap.js";
import { requirePaymentOrGate } from "@aya/shared/payments";

const hederaCfg = loadJsonConfig("hedera.json", {
  networkFallback: "testnet",
  transfer: { defaultSender: "operator" },
  hts: { defaultDecimals: 6, defaultInitialSupply: "0" },
  saucerswap: { enabled: false }
});
const HEDERA_NETWORK = process.env.HEDERA_NETWORK ?? hederaCfg.networkFallback;
const OPERATOR_ID = AccountId.fromString(requireEnv("HEDERA_OPERATOR_ID"));
const OPERATOR_KEY = PrivateKey.fromString(requireEnv("HEDERA_OPERATOR_KEY"));
const HEDERA_EVM_RPC_URL = process.env.HEDERA_EVM_RPC_URL ?? "https://mainnet.hashio.io/api";
const HEDERA_EVM_CHAIN_ID = Number(process.env.HEDERA_EVM_CHAIN_ID ?? "295");

const client = (() => {
  const c = Client.forName(HEDERA_NETWORK);
  c.setOperator(OPERATOR_ID, OPERATOR_KEY);
  return c;
})();

const evmProvider = new JsonRpcProvider(HEDERA_EVM_RPC_URL);
const server = new McpServer({ name: "hedera-mcp", version: "0.1.0" });
const iface = new Interface(SAUCER_ABI);

function toEvmAddress(idOrHex: string): string {
  if (idOrHex.startsWith("0x")) return getAddress(idOrHex);
  // convert 0.0.x -> 0x...
  try {
    return getAddress("0x" + AccountId.fromString(idOrHex).toSolidityAddress());
  } catch {
    return getAddress(idOrHex);
  }
}

/** hedera_get_balance */
(server as any).tool(
  {
    name: "hedera_get_balance",
    description: "Get HBAR and HTS token balances for the operator account (or provided account).",
    inputSchema: z.object({
      accountId: z.string().optional().describe("Hedera account ID (0.0.x). Defaults to operator.")
    })
  },
  requirePaymentOrGate(
    "hedera_get_balance",
    async (args: any) => {
    const acct = AccountId.fromString(args.accountId ?? OPERATOR_ID.toString());
    const bal = await new AccountBalanceQuery().setAccountId(acct).execute(client);
    const hbar = bal.hbars.toTinybars().toString();
    const tokens: Record<string, string> = {};
    if (bal.tokens) {
      for (const [tokenId, amount] of bal.tokens) (tokens as any)[tokenId.toString()] = amount.toString();
    }
    return { content: [{ type: "json", json: { accountId: acct.toString(), hbarTinybars: hbar, tokens } }] };
    },
    { getPayer: () => OPERATOR_ID.toString() }
  )
);

/** hedera_transfer_hbar */
(server as any).tool(
  {
    name: "hedera_transfer_hbar",
    description: "Transfer HBAR from operator to another account",
    inputSchema: z.object({
      toAccountId: z.string(),
      amountTinybar: z.string().describe("Amount in tinybars as string"),
      memo: z.string().max(100).optional(),
      paymentTxHash: z.string().optional()
    })
  },
  requirePaymentOrGate(
    "hedera_transfer_hbar",
    async (args: any) => {
    const { toAccountId, amountTinybar, memo } = args;
    const tx = await new TransferTransaction()
      .addHbarTransfer(OPERATOR_ID, Hbar.fromTinybars(-Number(amountTinybar)))
      .addHbarTransfer(AccountId.fromString(toAccountId), Hbar.fromTinybars(Number(amountTinybar)))
      .setTransactionMemo(memo ?? "")
      .freezeWith(client)
      .sign(OPERATOR_KEY);
    const receipt = await (await tx.execute(client)).getReceipt(client);
    return { content: [{ type: "json", json: { status: receipt.status.toString() } }] };
    },
    { getPayer: () => OPERATOR_ID.toString(), getPaymentTxHash: (a: any) => a.paymentTxHash, hedera: { rpcUrl: HEDERA_EVM_RPC_URL } }
  )
);

/** hedera_hts_create_fungible */
(server as any).tool(
  {
    name: "hedera_hts_create_fungible",
    description: "Create an HTS fungible token with operator as treasury",
    inputSchema: z.object({
      name: z.string(),
      symbol: z.string(),
      decimals: z.number().int().min(0).max(18).optional(),
      initialSupply: z.string().optional(),
      paymentTxHash: z.string().optional()
    })
  },
  requirePaymentOrGate(
    "hedera_hts_create_fungible",
    async (args: any) => {
    const { name, symbol, decimals, initialSupply } = args;
    const d = decimals ?? (hederaCfg as any).hts?.defaultDecimals ?? 6;
    const init = initialSupply ?? (hederaCfg as any).hts?.defaultInitialSupply ?? "0";
    const tx = await new TokenCreateTransaction()
      .setTokenName(name)
      .setTokenSymbol(symbol)
      .setTreasuryAccountId(OPERATOR_ID)
      .setTokenType(TokenType.FungibleCommon)
      .setSupplyType(TokenSupplyType.Infinite)
      .setDecimals(d)
      .setInitialSupply(Number(init))
      .freezeWith(client)
      .sign(OPERATOR_KEY);
    const receipt = await (await tx.execute(client)).getReceipt(client);
    const tokenId = receipt.tokenId?.toString();
    return { content: [{ type: "json", json: { status: receipt.status.toString(), tokenId } }] };
    },
    { getPayer: () => OPERATOR_ID.toString(), getPaymentTxHash: (a: any) => a.paymentTxHash, hedera: { rpcUrl: HEDERA_EVM_RPC_URL } }
  )
);

/** hedera_hts_mint_nft */
(server as any).tool(
  {
    name: "hedera_hts_mint_nft",
    description: "Mint NFTs for an existing HTS NFT collection",
    inputSchema: z.object({
      tokenId: z.string(),
      metadata: z.array(z.string()).describe("Array of base64-encoded metadata blobs"),
      paymentTxHash: z.string().optional()
    })
  },
  requirePaymentOrGate(
    "hedera_hts_mint_nft",
    async (args: any) => {
    const { tokenId, metadata } = args;
    const { TokenMintTransaction } = await import("@hashgraph/sdk");
    const tx = await new TokenMintTransaction()
      .setTokenId(tokenId)
      .setMetadata(metadata.map((m: string) => Buffer.from(m, "base64")))
      .freezeWith(client)
      .sign(OPERATOR_KEY);
    const receipt = await (await tx.execute(client)).getReceipt(client);
    return { content: [{ type: "json", json: { status: receipt.status.toString(), serials: receipt.serials?.map((s) => s.toString()) } }] };
    },
    { getPayer: () => OPERATOR_ID.toString(), getPaymentTxHash: (a: any) => a.paymentTxHash, hedera: { rpcUrl: HEDERA_EVM_RPC_URL } }
  )
);

/** hedera_hts_associate */
(server as any).tool(
  {
    name: "hedera_hts_associate",
    description: "Associate an HTS token to an account (defaults to operator).",
    inputSchema: z.object({
      tokenId: z.string(),
      accountId: z.string().optional(),
      paymentTxHash: z.string().optional()
    })
  },
  requirePaymentOrGate(
    "hedera_hts_associate",
    async (args: any) => {
    const { tokenId, accountId } = args;
    const { TokenAssociateTransaction } = await import("@hashgraph/sdk");
    const acct = AccountId.fromString(accountId ?? OPERATOR_ID.toString());
    const tx = await new TokenAssociateTransaction()
      .setAccountId(acct)
      .setTokenIds([tokenId])
      .freezeWith(client)
      .sign(OPERATOR_KEY);
    const rcpt = await (await tx.execute(client)).getReceipt(client);
    return { content: [{ type: "json", json: { status: rcpt.status.toString(), accountId: acct.toString(), tokenId } }] };
    },
    { getPayer: () => OPERATOR_ID.toString(), getPaymentTxHash: (a: any) => a.paymentTxHash, hedera: { rpcUrl: HEDERA_EVM_RPC_URL } }
  )
);

/** hedera_hts_allowance */
(server as any).tool(
  {
    name: "hedera_hts_allowance",
    description: "Approve HTS allowance for a spender (native allowance).",
    inputSchema: z.object({
      tokenId: z.string(),
      spenderAccountId: z.string(),
      amount: z.string(),
      paymentTxHash: z.string().optional()
    })
  },
  requirePaymentOrGate(
    "hedera_hts_allowance",
    async (args: any) => {
    const { tokenId, spenderAccountId, amount } = args;
    const { AccountAllowanceApproveTransaction, AccountId } = await import("@hashgraph/sdk");
    const tx = await new AccountAllowanceApproveTransaction()
      .approveTokenAllowance(tokenId, OPERATOR_ID, AccountId.fromString(spenderAccountId), amount)
      .freezeWith(client)
      .sign(OPERATOR_KEY);
    const rcpt = await (await tx.execute(client)).getReceipt(client);
    return { content: [{ type: "json", json: { status: rcpt.status.toString() } }] };
    },
    { getPayer: () => OPERATOR_ID.toString(), getPaymentTxHash: (a: any) => a.paymentTxHash, hedera: { rpcUrl: HEDERA_EVM_RPC_URL } }
  )
);

/** hedera_quote_exact_input_single */
(server as any).tool(
  {
    name: "hedera_quote_exact_input_single",
    description: "Get SaucerSwap v2 quote for exactInputSingle via Hedera EVM RPC.",
    inputSchema: z.object({
      tokenIn: z.string().transform(getAddress),
      tokenOut: z.string().transform(getAddress),
      fee: z.number().int().optional(),
      amountIn: z.string(),
      sqrtPriceLimitX96: z.string().default("0"),
      paymentTxHash: z.string().optional()
    })
  },
  requirePaymentOrGate(
    "hedera_quote_exact_input_single",
    async (args: any) => {
    const { tokenIn, tokenOut, fee, amountIn, sqrtPriceLimitX96 } = args;
    if (!(hederaCfg as any).saucerswap?.enabled) return { content: [{ type: "text", text: "SaucerSwap disabled in config." }] };
    const quoterHex = toEvmAddress((hederaCfg as any).saucerswap.quoter);
    const quoter = new Contract(quoterHex, SAUCER_ABI, evmProvider);
    const result = await quoter.quoteExactInputSingle(tokenIn, tokenOut, fee ?? ((hederaCfg as any).saucerswap.defaultFee ?? 3000), amountIn, sqrtPriceLimitX96);
    const amountOut = (result?.amountOut ?? result?.[0] ?? result)?.toString?.() ?? String(result);
    return { content: [{ type: "json", json: { amountOut } }] };
    },
    { getPayer: () => OPERATOR_ID.toString(), getPaymentTxHash: (a: any) => a.paymentTxHash, hedera: { rpcUrl: HEDERA_EVM_RPC_URL } }
  )
);

/** hedera_swap_exact_input_single (builder) */
(server as any).tool(
  {
    name: "hedera_swap_exact_input_single_build",
    description: "Build unsigned EVM tx for SaucerSwap v2 exactInputSingle. Wallet must sign & submit.",
    inputSchema: z.object({
      tokenIn: z.string().transform(getAddress),
      tokenOut: z.string().transform(getAddress),
      fee: z.number().int().optional(),
      amountIn: z.string(),
      minAmountOut: z.string(),
      recipient: z.string().transform(getAddress).optional(),
      deadlineSec: z.number().int().default(() => Math.floor(Date.now() / 1000) + 600),
      sqrtPriceLimitX96: z.string().default("0"),
      paymentTxHash: z.string().optional()
    })
  },
  requirePaymentOrGate(
    "hedera_swap_exact_input_single_build",
    async (args: any) => {
    const { tokenIn, tokenOut, fee, amountIn, minAmountOut, recipient, deadlineSec, sqrtPriceLimitX96 } = args;
    if (!(hederaCfg as any).saucerswap?.enabled) return { content: [{ type: "text", text: "SaucerSwap disabled in config." }] };
    const routerHex = toEvmAddress((hederaCfg as any).saucerswap.router);
    const params = {
      tokenIn,
      tokenOut,
      fee: fee ?? (((hederaCfg as any).saucerswap.defaultFee) ?? 3000),
      recipient: recipient ?? getAddress("0x" + OPERATOR_ID.toSolidityAddress()),
      deadline: BigInt(deadlineSec),
      amountIn: BigInt(amountIn),
      amountOutMinimum: BigInt(minAmountOut),
      sqrtPriceLimitX96: BigInt(sqrtPriceLimitX96)
    };
    const data = iface.encodeFunctionData("exactInputSingle", [params]);
    const unsigned = { chainId: HEDERA_EVM_CHAIN_ID, to: routerHex, data };
    return { content: [{ type: "json", json: unsigned }] };
    },
    { getPayer: () => OPERATOR_ID.toString(), getPaymentTxHash: (a: any) => a.paymentTxHash, hedera: { rpcUrl: HEDERA_EVM_RPC_URL } }
  )
);

await startServer(server);
