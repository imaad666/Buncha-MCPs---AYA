import { ethers } from "ethers";
type Network = "hedera" | "ethereum" | "base" | string;
export type PaymentConfig = {
    mode: "token-gate" | "pay-per-call" | "free";
    tokenGate?: {
        network: Network;
        tokenAddressOrId: string;
        minBalance?: string;
    };
    payPerCall?: {
        network: Network;
        payTo: string;
        priceWei: string;
    };
    exemptions?: string[];
};
export declare function getPaymentsConfig(): PaymentConfig;
export declare function isToolExempt(toolName: string, cfg: PaymentConfig): boolean;
export declare function requirePaymentOrGate<TArgs extends Record<string, unknown>>(toolName: string, handler: (args: TArgs, extra?: unknown) => Promise<unknown> | unknown, opts?: {
    getPayer?: (args: TArgs) => string | undefined;
    getPaymentTxHash?: (args: TArgs) => string | undefined;
    evmProvider?: ethers.Provider;
    hedera?: {
        rpcUrl: string;
    };
}): any;
export {};
