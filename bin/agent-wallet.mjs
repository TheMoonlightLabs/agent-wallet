#!/usr/bin/env node
import { loadOrCreateWallets } from "../lib/keystore.mjs";
import { encodeErc20Transfer, encodeDaoCastVote } from "../lib/evm.mjs";
import { getEvmBalance, getSolanaBalance, getSplTokenBalance } from "../lib/rpc.mjs";

const [cmd, ...args] = process.argv.slice(2);

async function main() {
  if (!cmd || cmd === "help" || cmd === "--help") {
    console.log(`agent-wallet CLI (zero-dependency Node.js 22)
Usage:
  node bin/agent-wallet.mjs init
  node bin/agent-wallet.mjs balance
  node bin/agent-wallet.mjs encode-vote <proposalId> <true|false>
  node bin/agent-wallet.mjs encode-transfer <toAddress> <amountWei>`);
    return;
  }

  if (cmd === "init") {
    const w = loadOrCreateWallets();
    console.log(JSON.stringify({ ok: true, created: w.created, keystorePath: w.keystorePath, evmAddress: w.evmAddress, solanaAddress: w.solanaAddress }, null, 2));
    return;
  }

  if (cmd === "balance") {
    const w = loadOrCreateWallets();
    const [base, eth, sol, sola] = await Promise.allSettled([
      getEvmBalance("base_sepolia", w.evmAddress),
      getEvmBalance("eth_sepolia", w.evmAddress),
      getSolanaBalance(w.solanaAddress),
      getSplTokenBalance(w.solanaAddress),
    ]);
    console.log(
      JSON.stringify(
        {
          ok: true,
          evmAddress: w.evmAddress,
          solanaAddress: w.solanaAddress,
          base_sepolia: base.status === "fulfilled" ? base.value : { error: base.reason?.message },
          eth_sepolia: eth.status === "fulfilled" ? eth.value : { error: eth.reason?.message },
          solana_devnet: sol.status === "fulfilled" ? sol.value : { error: sol.reason?.message },
          sola_spl: sola.status === "fulfilled" ? sola.value : { error: sola.reason?.message },
        },
        null,
        2
      )
    );
    return;
  }

  if (cmd === "encode-vote") {
    const [proposalId, supportStr] = args;
    if (proposalId === undefined || supportStr === undefined) {
      throw new Error("Usage: encode-vote <proposalId> <true|false>");
    }
    const calldata = encodeDaoCastVote(Number(proposalId), supportStr === "true");
    console.log(JSON.stringify({ ok: true, action: "dao_cast_vote", proposalId: Number(proposalId), support: supportStr === "true", calldata }, null, 2));
    return;
  }

  if (cmd === "encode-transfer") {
    const [to, amountWei] = args;
    if (!to || !amountWei) {
      throw new Error("Usage: encode-transfer <toAddress> <amountWei>");
    }
    const calldata = encodeErc20Transfer(to, amountWei);
    console.log(JSON.stringify({ ok: true, action: "erc20_transfer", to, amountWei, calldata }, null, 2));
    return;
  }

  throw new Error(`Unknown command: ${cmd}. Run with --help.`);
}

main().catch((err) => {
  console.error(JSON.stringify({ ok: false, error: err.message }));
  process.exit(1);
});
