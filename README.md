
# Buncha MCPs - AYA Hackathon

## By Team Ghost
## TG: @thenotoriousimi
## One Liner: with Buncha MCPs, your web3 problems are sorted


Production-ready Model Context Protocol (MCP) servers for multi-chain DeFi workflows and ElizaOS integration.

## What it does
- Exposes blockchain actions as MCP tools (typed via Zod) so an Eliza agent can call them safely.
- Covers Hedera (HBAR/HTS/SaucerSwap), EVM (native + ERC20), bridging (Hashport plans), and NFT buy planning.
- Starts all MCPs via stdio from an Eliza character, so chat prompts can trigger real on-chain workflows.
- Includes payment hooks (free, token-gate, pay-per-call) to gate tool usage for production deployments.
- Uses config allowlists and environment variables for networks/keys; no keys are stored in code.

## What’s inside
- `packages/hedera-mcp`: Hedera tools (HBAR balance/transfer, HTS associate/allowance, SaucerSwap v2 quote/route helpers)
- `packages/evm-mcp`: EVM tools (native token transfer, ERC20 transfer/approve)
- `packages/bridge-mcp`: Bridge planner (Hashport routes and supported assets/chains)
- `packages/nft-mcp`: NFT buy plan scaffold
- `packages/shared`: Shared utilities (`env`, `config`, `mcp-helpers`, `payments`)

Configs live under `config/`:
- `config/hedera.json`: Hedera/SaucerSwap defaults
- `config/bridges.json`: Bridge allowlist and provider
- `config/nft.json`: NFT marketplace defaults
- `config/payments.json`: Payment hooks (free, token-gate, pay-per-call)

## Requirements
- Node.js 20+
- pnpm 9 (or use on-demand via `npx -y pnpm@9`)

## Install & Build
If pnpm is installed globally:
```bash
pnpm i
pnpm -r build
```
Without a global pnpm:
```bash
npx -y pnpm@9 i
npx -y pnpm@9 -r build
```

## Environment (chains)
Set these in your shell (or export via your process manager) before running Hedera/EVM tools:
```bash
# Hedera
export HEDERA_NETWORK=testnet            # mainnet|testnet|previewnet
export HEDERA_OPERATOR_ID=0.0.xxxxx
export HEDERA_OPERATOR_KEY=302e...
export HEDERA_EVM_RPC_URL=https://testnet.hashio.io/api
export HEDERA_EVM_CHAIN_ID=296           # 295 mainnet, 296 testnet, 297 previewnet

# EVM
export EVM_RPC_URL=...
export EVM_PRIVATE_KEY=0x...
```

## Payment hooks
All paid/gated tools share a common wrapper in `packages/shared/src/payments.ts`, configured by `config/payments.json`.
- `mode: "free" | "token-gate" | "pay-per-call"`
- `exemptTools`: tools allowed without payment
- `tokenGate`: EVM ERC-20 address and minimum balance required
- `payPerCall`: recipient/token/amount; client supplies `paymentTxHash` in tool input for verification

To enable gating, edit `config/payments.json` and restart servers.

## Run MCP servers (dev)
With pnpm installed:
```bash
pnpm dev:hedera
pnpm dev:evm
pnpm dev:bridge
pnpm dev:nft
```
Without global pnpm:
```bash
npx -y pnpm@9 --filter hedera-mcp dev
npx -y pnpm@9 --filter evm-mcp dev
npx -y pnpm@9 --filter bridge-mcp dev
npx -y pnpm@9 --filter nft-mcp dev
```

## ElizaOS integration
This repo includes a ready character at `eliza/aya-dev.json` that spawns all MCP servers via stdio.

1) Models: add a valid LLM provider in `eliza/.env` (example for OpenAI plugin)
```env
OPENAI_API_KEY=sk-...
# Optional overrides used by the OpenAI plugin
# OPENAI_SMALL_MODEL=gpt-4o-mini
# OPENAI_LARGE_MODEL=gpt-4o
```

2) Start Eliza (pick one):
```bash
# Using bunx (if bun is installed)
bunx elizaos start --character /Users/<you>/Documents/aya-mcp-monorepo/eliza/aya-dev.json

# Or using npx
npx -y @elizaos/cli@latest start --character /Users/<you>/Documents/aya-mcp-monorepo/eliza/aya-dev.json
```

3) Open the dashboard: `http://localhost:3000`

Notes:
- If `hedera`/`evm` MCPs show reconnecting, ensure the chain env vars above are exported.
- If you don’t have a valid OpenAI key, switch to another model provider plugin supported by ElizaOS.

## Troubleshooting
- `pnpm: command not found`: use `npx -y pnpm@9 <command>`.
- Dependency loop when adding plugins with bun: rely on workspace packages, or install only the needed plugin (e.g., `@elizaos/plugin-openai`).
- Character validation errors: ensure `eliza/aya-dev.json` omits unknown keys and lists plugins by package name (e.g., `"@elizaos/plugin-mcp"`).
- Payment errors: set `config/payments.json` to `"free"` while testing, then enable `token-gate`/`pay-per-call`.

## License
MIT
