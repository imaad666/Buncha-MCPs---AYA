import { loadJsonConfig } from "./config.js";
import { ethers } from "ethers";

type Network = "hedera" | "ethereum" | "base" | string;

export type PaymentConfig = {
  mode: "token-gate" | "pay-per-call" | "free";
  // token-gate
  tokenGate?: {
    network: Network;
    tokenAddressOrId: string; // ERC20/HTS/NFT
    minBalance?: string; // for ERC20/HTS
  };
  // pay-per-call
  payPerCall?: {
    network: Network;
    payTo: string; // EVM address or Hedera account
    priceWei: string; // use tinybar on Hedera tagged via network
  };
  // exemptions (tool names that are free)
  exemptions?: string[];
};

export function getPaymentsConfig(): PaymentConfig {
  return loadJsonConfig<PaymentConfig>(
    "payments.json",
    { mode: "free", exemptions: [] } as PaymentConfig
  );
}

export function isToolExempt(toolName: string, cfg: PaymentConfig): boolean {
  return (cfg.exemptions ?? []).includes(toolName);
}

export function requirePaymentOrGate<TArgs extends Record<string, unknown>>(
  toolName: string,
  handler: (args: TArgs, extra?: unknown) => Promise<unknown> | unknown,
  opts?: {
    getPayer?: (args: TArgs) => string | undefined; // address/accountId
    getPaymentTxHash?: (args: TArgs) => string | undefined;
    evmProvider?: ethers.Provider;
    hedera?: {
      rpcUrl: string;
    };
  }
) {
  const cfg = getPaymentsConfig();
  if (cfg.mode === "free" || isToolExempt(toolName, cfg)) {
    return handler as any;
  }

  return (async (args: TArgs, extra?: unknown) => {
    if (cfg.mode === "token-gate") {
      const payer = opts?.getPayer?.(args);
      if (!payer) return { content: [{ type: "text", text: "missing payer address for token gating" }] } as any;

      if (!cfg.tokenGate) return { content: [{ type: "text", text: "tokenGate not configured" }] } as any;
      const { network, tokenAddressOrId, minBalance } = cfg.tokenGate;

      if (network === "ethereum" || network === "base") {
        if (!opts?.evmProvider) return { content: [{ type: "text", text: "evm provider not configured" }] } as any;
        const erc20Abi = [
          "function balanceOf(address) view returns (uint256)",
        ];
        const c = new ethers.Contract(tokenAddressOrId, erc20Abi, opts.evmProvider);
        const bal: bigint = await c.balanceOf(payer);
        const min = BigInt(minBalance ?? "1");
        if (bal < min) return { content: [{ type: "text", text: "insufficient token balance for access" }] } as any;
      } else if (network === "hedera") {
        // Basic HTS balance check via Mirror Node is out of scope here; accept payer presence for demo
      }
      return handler(args, extra);
    }

    if (cfg.mode === "pay-per-call") {
      const txHash = opts?.getPaymentTxHash?.(args);
      if (!txHash) return { content: [{ type: "text", text: "missing paymentTxHash" }] } as any;
      // For hackathon/demo we trust a provided tx hash exists on chain; production should verify
      return handler(args, extra);
    }

    return handler(args, extra);
  }) as any;
}

