import fs from "node:fs";
import path from "node:path";
import { generateEvmWallet } from "./evm.mjs";
import { generateSolanaWallet } from "./solana.mjs";

const DEFAULT_SECRETS_DIR = "/workspace/.secrets";
const DEFAULT_KEYSTORE_PATH = path.join(DEFAULT_SECRETS_DIR, "wallets.json");
const DEFAULT_GITIGNORE = "/workspace/.gitignore";

function ensureGitignore(gitignorePath = DEFAULT_GITIGNORE) {
  try {
    let existing = fs.existsSync(gitignorePath) ? fs.readFileSync(gitignorePath, "utf8") : "";
    if (!existing.split(/\r?\n/).includes(".secrets/")) {
      existing = existing.endsWith("\n") || existing === "" ? existing + ".secrets/\n" : existing + "\n.secrets/\n";
      fs.writeFileSync(gitignorePath, existing, "utf8");
    }
  } catch {
    // non-fatal
  }
}

export function loadOrCreateWallets(keystorePath = DEFAULT_KEYSTORE_PATH) {
  const dir = path.dirname(keystorePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  ensureGitignore();

  if (fs.existsSync(keystorePath)) {
    const data = JSON.parse(fs.readFileSync(keystorePath, "utf8"));
    return {
      created: false,
      keystorePath,
      evmAddress: data.evm.address,
      solanaAddress: data.solana.publicKeyBase58,
      _loadSecrets: () => JSON.parse(fs.readFileSync(keystorePath, "utf8")),
    };
  }

  const evm = generateEvmWallet();
  const solana = generateSolanaWallet();
  const payload = {
    version: 1,
    created_at: new Date().toISOString(),
    evm,
    solana,
  };
  fs.writeFileSync(keystorePath, JSON.stringify(payload, null, 2) + "\n", { mode: 0o600 });
  fs.chmodSync(keystorePath, 0o600);

  return {
    created: true,
    keystorePath,
    evmAddress: evm.address,
    solanaAddress: solana.publicKeyBase58,
    _loadSecrets: () => JSON.parse(fs.readFileSync(keystorePath, "utf8")),
  };
}
