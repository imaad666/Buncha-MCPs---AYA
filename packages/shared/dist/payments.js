import { loadJsonConfig } from "./config.js";
import { ethers } from "ethers";
export function getPaymentsConfig() {
    return loadJsonConfig("payments.json", { mode: "free", exemptions: [] });
}
export function isToolExempt(toolName, cfg) {
    return (cfg.exemptions ?? []).includes(toolName);
}
export function requirePaymentOrGate(toolName, handler, opts) {
    const cfg = getPaymentsConfig();
    if (cfg.mode === "free" || isToolExempt(toolName, cfg)) {
        return handler;
    }
    return (async (args, extra) => {
        if (cfg.mode === "token-gate") {
            const payer = opts?.getPayer?.(args);
            if (!payer)
                return { content: [{ type: "text", text: "missing payer address for token gating" }] };
            if (!cfg.tokenGate)
                return { content: [{ type: "text", text: "tokenGate not configured" }] };
            const { network, tokenAddressOrId, minBalance } = cfg.tokenGate;
            if (network === "ethereum" || network === "base") {
                if (!opts?.evmProvider)
                    return { content: [{ type: "text", text: "evm provider not configured" }] };
                const erc20Abi = [
                    "function balanceOf(address) view returns (uint256)",
                ];
                const c = new ethers.Contract(tokenAddressOrId, erc20Abi, opts.evmProvider);
                const bal = await c.balanceOf(payer);
                const min = BigInt(minBalance ?? "1");
                if (bal < min)
                    return { content: [{ type: "text", text: "insufficient token balance for access" }] };
            }
            else if (network === "hedera") {
                // Basic HTS balance check via Mirror Node is out of scope here; accept payer presence for demo
            }
            return handler(args, extra);
        }
        if (cfg.mode === "pay-per-call") {
            const txHash = opts?.getPaymentTxHash?.(args);
            if (!txHash)
                return { content: [{ type: "text", text: "missing paymentTxHash" }] };
            // For hackathon/demo we trust a provided tx hash exists on chain; production should verify
            return handler(args, extra);
        }
        return handler(args, extra);
    });
}
