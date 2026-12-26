export const RPCS = {
  base_sepolia: "https://sepolia.base.org",
  eth_sepolia: "https://ethereum-sepolia-rpc.publicnode.com",
  solana_devnet: "https://api.devnet.solana.com",
};

export async function jsonRpc(url, method, params = []) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  if (!res.ok) throw new Error(`RPC HTTP ${res.status}: ${await res.text()}`);
  const data = await res.json();
  if (data.error) throw new Error(`RPC error ${data.error.code}: ${data.error.message}`);
  return data.result;
}

export async function getEvmBalance(network, address) {
  const url = RPCS[network];
  if (!url) throw new Error(`Unknown EVM network: ${network}`);
  const weiHex = await jsonRpc(url, "eth_getBalance", [address, "latest"]);
  const wei = BigInt(weiHex);
  return { network, address, wei: wei.toString(), eth: Number(wei) / 1e18 };
}

export async function getSolanaBalance(address) {
  const res = await jsonRpc(RPCS.solana_devnet, "getBalance", [address]);
  const lamports = res.value ?? 0;
  return { network: "solana_devnet", address, lamports, sol: lamports / 1e9 };
}

export async function requestSolanaAirdrop(address, lamports = 1_000_000_000) {
  return await jsonRpc(RPCS.solana_devnet, "requestAirdrop", [address, lamports]);
}

export async function broadcastSolanaTx(txBase64) {
  return await jsonRpc(RPCS.solana_devnet, "sendTransaction", [
    txBase64,
    { encoding: "base64", preflightCommitment: "confirmed" },
  ]);
}
