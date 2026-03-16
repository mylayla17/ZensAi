/**
 * ZensAI Contract Addresses Configuration
 * 
 * Multi-chain deployment addresses for testnets
 * Update these after deploying to each network
 */

export const CHAIN_IDS = {
  POLYGON_AMOY: 80002,
  ARBITRUM_SEPOLIA: 421614,
  SEPOLIA: 11155111,
  LOCALHOST: 31337,
} as const;

export const CHAIN_NAMES: Record<number, string> = {
  [CHAIN_IDS.POLYGON_AMOY]: "Polygon Amoy",
  [CHAIN_IDS.ARBITRUM_SEPOLIA]: "Arbitrum Sepolia",
  [CHAIN_IDS.SEPOLIA]: "Ethereum Sepolia",
  [CHAIN_IDS.LOCALHOST]: "Localhost",
};

// USDT Token Addresses by Chain
export const USDT_ADDRESSES: Record<number, string> = {
  [CHAIN_IDS.POLYGON_AMOY]: "0x0CE3debb9Ff5975C9617e6276f020E7fDdE249B6",
  [CHAIN_IDS.ARBITRUM_SEPOLIA]: "0xe6B817E3bf3a97fFf5037855DADAd7328c7876e4",
  [CHAIN_IDS.SEPOLIA]: "0x7169D38820dfd117C3FA1f22a697dBA58d90BA06",
  [CHAIN_IDS.LOCALHOST]: "0x0000000000000000000000000000000000000000",
};

// Contract Addresses - Update after deployment
export const CONTRACT_ADDRESSES: Record<number, {
  escrow: string;
  reputation: string;
  deployedAt?: string;
}> = {
  [CHAIN_IDS.POLYGON_AMOY]: {
    escrow: "0x0000000000000000000000000000000000000000",
    reputation: "0x0000000000000000000000000000000000000000",
  },
  [CHAIN_IDS.ARBITRUM_SEPOLIA]: {
    escrow: "0x0000000000000000000000000000000000000000",
    reputation: "0x0000000000000000000000000000000000000000",
  },
  [CHAIN_IDS.SEPOLIA]: {
    escrow: "0x0000000000000000000000000000000000000000",
    reputation: "0x0000000000000000000000000000000000000000",
  },
  [CHAIN_IDS.LOCALHOST]: {
    escrow: "0x0000000000000000000000000000000000000000",
    reputation: "0x0000000000000000000000000000000000000000",
  },
};

// RPC URLs
export const RPC_URLS: Record<number, string> = {
  [CHAIN_IDS.POLYGON_AMOY]: "https://rpc-amoy.polygon.technology",
  [CHAIN_IDS.ARBITRUM_SEPOLIA]: "https://sepolia-rollup.arbitrum.io/rpc",
  [CHAIN_IDS.SEPOLIA]: "https://eth-sepolia.g.alchemy.com/v2/demo",
  [CHAIN_IDS.LOCALHOST]: "http://127.0.0.1:8545",
};

// Block Explorer URLs
export const EXPLORER_URLS: Record<number, string> = {
  [CHAIN_IDS.POLYGON_AMOY]: "https://amoy.polygonscan.com",
  [CHAIN_IDS.ARBITRUM_SEPOLIA]: "https://sepolia.arbiscan.io",
  [CHAIN_IDS.SEPOLIA]: "https://sepolia.etherscan.io",
  [CHAIN_IDS.LOCALHOST]: "",
};

// Helper functions
export function getEscrowAddress(chainId: number): string | undefined {
  return CONTRACT_ADDRESSES[chainId]?.escrow;
}

export function getReputationAddress(chainId: number): string | undefined {
  return CONTRACT_ADDRESSES[chainId]?.reputation;
}

export function getUSDTAddress(chainId: number): string | undefined {
  return USDT_ADDRESSES[chainId];
}

export function getExplorerUrl(chainId: number, txHash?: string, address?: string): string {
  const baseUrl = EXPLORER_URLS[chainId] || "";
  if (txHash) return `${baseUrl}/tx/${txHash}`;
  if (address) return `${baseUrl}/address/${address}`;
  return baseUrl;
}

export function isContractDeployed(chainId: number): boolean {
  const addresses = CONTRACT_ADDRESSES[chainId];
  if (!addresses) return false;
  return addresses.escrow !== "0x0000000000000000000000000000000000000000";
}

// Default chain
export const DEFAULT_CHAIN_ID = CHAIN_IDS.POLYGON_AMOY;

// Supported chains
export const SUPPORTED_CHAINS = [
  CHAIN_IDS.POLYGON_AMOY,
  CHAIN_IDS.ARBITRUM_SEPOLIA,
];
