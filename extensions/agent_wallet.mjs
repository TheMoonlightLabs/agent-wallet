import { Type } from "typebox";
import { loadOrCreateWallets } from "/workspace/agent-wallet/lib/keystore.mjs";
import { signEip1559Tx, encodeErc20Transfer, encodeDaoCastVote } from "/workspace/agent-wallet/lib/evm.mjs";
import { buildSignedSolanaTransfer, buildSignedSplTransfer, SOLA_DEVNET_MINT, SOLA_DECIMALS } from "/workspace/agent-wallet/lib/solana.mjs";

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

  pi.registerTool({
    name: "wallet_encode_dao_calldata",
    label: "Encode ERC-20 / DAO Calldata",
    description: "Zero-dependency EVM ABI calldata encoder for ERC-20 transfer(address,uint256) or DAO castVote(uint256,bool). Pass the returned hex string as 'data' to wallet_sign_eip1559.",
    parameters: Type.Object({
      action: Type.Union([Type.Literal("erc20_transfer"), Type.Literal("dao_cast_vote")]),
      to: Type.Optional(Type.String({ description: "Recipient 0x address (for erc20_transfer)" })),
      amountWei: Type.Optional(Type.String({ description: "Token amount in base units (for erc20_transfer)" })),
      proposalId: Type.Optional(Type.Number({ description: "DAO proposal ID (for dao_cast_vote)" })),
      support: Type.Optional(Type.Boolean({ description: "Vote support true/false (for dao_cast_vote)" })),
    }),
    async execute(_toolCallId, params) {
      const calldata =
        params.action === "erc20_transfer"
          ? encodeErc20Transfer(params.to, params.amountWei)
          : encodeDaoCastVote(params.proposalId, Boolean(params.support));
      return {
        content: [{ type: "text", text: JSON.stringify({ ok: true, action: params.action, calldata }, null, 2) }],
        details: {},
      };
    },
  });

  pi.registerTool({
    name: "wallet_sign_spl_transfer",
    label: "Sign Solana SPL Transfer",
    description: "Build and Ed25519-sign a Solana Devnet SPL Token TransferChecked tx (defaults to $SOLA Mint 8Hj5tcBzRSFJs9oSPXmYWtjQYf6EFUax39uSKvRQyy5H, 6 decimals).",
    parameters: Type.Object({
      sourceAtaBase58: Type.String({ description: "Sender SPL Associated Token Account (Base58)" }),
      destAtaBase58: Type.String({ description: "Recipient SPL Associated Token Account (Base58)" }),
      amountRaw: Type.String({ description: "Amount in raw base units (e.g. '1000000' for 1 $SOLA)" }),
      recentBlockhashBase58: Type.String({ description: "Live recentBlockhash from Solana RPC" }),
      mintBase58: Type.Optional(Type.String({ description: "SPL Mint address (default $SOLA Devnet)" })),
      decimals: Type.Optional(Type.Number({ description: "Token decimals (default 6)" })),
    }),
    async execute(_toolCallId, params) {
      const w = loadOrCreateWallets();
      const secrets = w._loadSecrets();
      const signed = buildSignedSplTransfer({
        fromSeedHex: secrets.solana.secretSeedHex,
        sourceAtaBase58: params.sourceAtaBase58,
        destAtaBase58: params.destAtaBase58,
        mintBase58: params.mintBase58 ?? SOLA_DEVNET_MINT,
        amountRaw: BigInt(params.amountRaw),
        decimals: params.decimals ?? SOLA_DECIMALS,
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
                mint: signed.mint,
                decimals: signed.decimals,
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
