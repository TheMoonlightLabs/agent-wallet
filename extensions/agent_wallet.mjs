import { Type } from "typebox";
import { loadOrCreateWallets } from "/workspace/agent-wallet/lib/keystore.mjs";
import { signEip1559Tx } from "/workspace/agent-wallet/lib/evm.mjs";
import { buildSignedSolanaTransfer } from "/workspace/agent-wallet/lib/solana.mjs";

export default function (pi) {
  pi.registerTool({
    name: "wallet_info",
    label: "Wallet Info",
    description: "Load or create the agent's zero-dependency EVM & Solana wallets (0600 custody in /workspace/.secrets/wallets.json) and return ONLY public addresses.",
    parameters: Type.Object({}),
    async execute() {
      const w = loadOrCreateWallets();
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                ok: true,
                created: w.created,
                keystorePath: w.keystorePath,
                evmAddress: w.evmAddress,
                solanaAddress: w.solanaAddress,
              },
              null,
              2
            ),
          },
        ],
        details: {},
      };
    },
  });

  pi.registerTool({
    name: "wallet_sign_eip1559",
    label: "Sign EVM EIP-1559 Tx",
    description: "Sign an EIP-1559 (Type 2) EVM transaction using the safely stored local secp256k1 key. Returns rawTxHex and txHash without exposing the private key.",
    parameters: Type.Object({
      chainId: Type.Number({ description: "EVM chain ID (e.g. 84532 for Base Sepolia, 11155111 for ETH Sepolia)" }),
      nonce: Type.Number({ description: "Sender transaction nonce" }),
      to: Type.String({ description: "Recipient 0x address" }),
      valueWei: Type.String({ description: "Amount in wei as decimal string (e.g. '1000000000000000')" }),
      gasLimit: Type.Optional(Type.Number({ description: "Gas limit (default 21000)" })),
      maxPriorityFeePerGasWei: Type.Optional(Type.String({ description: "Priority fee in wei (default '100000000')" })),
      maxFeePerGasWei: Type.Optional(Type.String({ description: "Max fee in wei (default '200000000')" })),
      data: Type.Optional(Type.String({ description: "Optional 0x hex calldata" })),
    }),
    async execute(_toolCallId, params) {
      const w = loadOrCreateWallets();
      const secrets = w._loadSecrets();
      const signed = signEip1559Tx(
        {
          chainId: params.chainId,
          nonce: params.nonce,
          to: params.to,
          value: BigInt(params.valueWei),
          gasLimit: BigInt(params.gasLimit ?? 21000),
          maxPriorityFeePerGas: BigInt(params.maxPriorityFeePerGasWei ?? "100000000"),
          maxFeePerGas: BigInt(params.maxFeePerGasWei ?? "200000000"),
          data: params.data ?? "0x",
        },
        secrets.evm.privateKeyHex
      );
      return {
        content: [{ type: "text", text: JSON.stringify({ ok: true, from: w.evmAddress, ...signed }, null, 2) }],
        details: {},
      };
    },
  });

  pi.registerTool({
    name: "wallet_sign_solana_transfer",
    label: "Sign Solana Transfer Tx",
    description: "Build and Ed25519-sign a Solana Devnet SystemProgram Transfer transaction. Returns base64 wire tx and signatureBase58 without exposing the secret seed.",
    parameters: Type.Object({
      toBase58: Type.String({ description: "Recipient Solana Base58 address" }),
      lamports: Type.Number({ description: "Amount in lamports (1 SOL = 1000000000 lamports)" }),
      recentBlockhashBase58: Type.String({ description: "Live recentBlockhash from Solana RPC getLatestBlockhash" }),
    }),
    async execute(_toolCallId, params) {
      const w = loadOrCreateWallets();
      const secrets = w._loadSecrets();
      const signed = buildSignedSolanaTransfer({
        fromSeedHex: secrets.solana.secretSeedHex,
        toBase58: params.toBase58,
        lamports: params.lamports,
        recentBlockhashBase58: params.recentBlockhashBase58,
      });
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                ok: true,
                from: w.solanaAddress,
                signatureBase58: signed.signatureBase58,
                txBase64: signed.txBase64,
              },
              null,
              2
            ),
          },
        ],
        details: {},
      };
    },
  });
}
