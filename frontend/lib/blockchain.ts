import {
  BrowserProvider,
  Contract,
  ContractTransactionResponse,
  EventLog,
  ethers,
  parseEther,
} from "ethers";

export const SEPOLIA_CHAIN_ID = 11155111;

export type ActivityType = "TREE_PLANTING" | "SOLAR" | "WIND" | "REFORESTATION";

export type WalletConnection = {
  address: string;
  provider: BrowserProvider;
  chainId: number;
};

export type MintResult = {
  txHash: string;
  tokenId: string;
};

export type ListingResult = {
  txHash: string;
  listingId: string;
};

export type CreditItem = {
  tokenId: string;
  balance: string;
  activityType?: number;
  carbonTons?: string;
  verificationHash?: string;
  issuedAt?: string;
  verifiedBy?: string;
  isFraudFlagged?: boolean;
};

export type MarketplaceListing = {
  listingId: string;
  tokenId: string;
  seller: string;
  priceEth: string;
  status: string;
};

type MockCredit = CreditItem & { owner: string };

type MockListing = MarketplaceListing & {
  priceWei: string;
};

type EthereumProviderLike = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (
    event: string,
    listener: (...args: unknown[]) => void,
  ) => void;
};

type ParsedBlockchainError = {
  code: string;
  message: string;
};

const CARBON_CREDIT_ABI = [
  "event CreditMinted(uint256 indexed tokenId, address indexed to, uint8 activityType, uint256 carbonTons, bytes32 verificationHash, address verifiedBy)",
  "function mintCredit(address to, uint8 activityType_, uint256 carbonTons, bytes32 verificationHash) external returns (uint256)",
  "function balanceOf(address account, uint256 id) external view returns (uint256)",
  "function getCredit(uint256 tokenId) external view returns (tuple(uint8 activityType,uint256 carbonTons,bytes32 verificationHash,uint256 issuedAt,address verifiedBy,bool isFraudFlagged))",
] as const;

const MARKETPLACE_ABI = [
  "function createListing(uint256 tokenId, uint256 priceWei) external returns (uint256)",
  "function buyListing(uint256 listingId) external payable",
  "function getListing(uint256 listingId) external view returns (tuple(uint256 id,uint256 tokenId,address seller,uint256 priceWei,uint8 status))",
  "function getActiveListings() external view returns (tuple(uint256 id,uint256 tokenId,address seller,uint256 priceWei,uint8 status)[])",
] as const;

const ACTIVITY_MAP: Record<ActivityType, number> = {
  TREE_PLANTING: 0,
  SOLAR: 1,
  WIND: 2,
  REFORESTATION: 3,
};

const MOCK_CREDITS_KEY = "carbonshield_mock_credits";
const MOCK_LISTINGS_KEY = "carbonshield_mock_listings";

function boolFromEnv(value: string | undefined): boolean {
  return ["1", "true", "yes", "on"].includes((value ?? "").toLowerCase());
}

export function isMockBlockchainEnabled(): boolean {
  return (
    boolFromEnv(process.env.NEXT_PUBLIC_USE_MOCK_BLOCKCHAIN) ||
    boolFromEnv(process.env.USE_MOCK_BLOCKCHAIN)
  );
}

async function waitMockConfirmation(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 2000));
}

function randomHex(bytes: number): string {
  const chars = "0123456789abcdef";
  let value = "";
  for (let i = 0; i < bytes * 2; i += 1) {
    value += chars[Math.floor(Math.random() * chars.length)];
  }
  return value;
}

function readMockJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeMockJson<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(key, JSON.stringify(value));
}

function getMockAddress(): string {
  if (typeof window === "undefined")
    return "0x000000000000000000000000000000000000dEaD";
  const existing = window.localStorage.getItem("carbonshield_mock_wallet");
  if (existing) return existing;
  const generated = `0x${randomHex(20)}`;
  window.localStorage.setItem("carbonshield_mock_wallet", generated);
  return generated;
}

function formatMockStatus(value: number | bigint): string {
  const normalized = Number(value);
  if (normalized === 0) return "ACTIVE";
  if (normalized === 1) return "SOLD";
  if (normalized === 2) return "CANCELLED";
  return String(value);
}

function getEthereum(): EthereumProviderLike {
  if (typeof window === "undefined") {
    throw new Error("Wallet is available only in the browser");
  }

  const maybeEthereum = (window as Window & { ethereum?: EthereumProviderLike })
    .ethereum;
  if (!maybeEthereum) {
    throw new Error("MetaMask not installed");
  }
  return maybeEthereum;
}

function getContractAddresses() {
  const fallbackAddress = process.env.NEXT_PUBLIC_CONTRACT_ADDRESS;
  const carbonAddress =
    process.env.NEXT_PUBLIC_CARBON_CREDIT_CONTRACT_ADDRESS ?? fallbackAddress;
  const marketplaceAddress =
    process.env.NEXT_PUBLIC_MARKETPLACE_CONTRACT_ADDRESS ?? fallbackAddress;

  if (!carbonAddress) {
    throw new Error(
      "NEXT_PUBLIC_CARBON_CREDIT_CONTRACT_ADDRESS is not configured",
    );
  }
  if (!marketplaceAddress) {
    throw new Error(
      "NEXT_PUBLIC_MARKETPLACE_CONTRACT_ADDRESS is not configured",
    );
  }

  return { carbonAddress, marketplaceAddress };
}

function normalizeVerificationHash(value: string): string {
  const trimmed = value.trim();
  if (/^0x[0-9a-fA-F]{64}$/.test(trimmed)) {
    return trimmed;
  }
  return ethers.keccak256(ethers.toUtf8Bytes(trimmed));
}

function parseTxError(error: unknown): ParsedBlockchainError {
  const raw = error as {
    code?: string | number;
    reason?: string;
    message?: string;
    shortMessage?: string;
  };

  if (raw?.code === 4001 || raw?.code === "ACTION_REJECTED") {
    return {
      code: "USER_REJECTED",
      message: "Transaction was rejected by user",
    };
  }

  const message =
    raw?.reason ||
    raw?.shortMessage ||
    raw?.message ||
    "Blockchain request failed";
  const lower = message.toLowerCase();

  if (lower.includes("insufficient funds")) {
    return {
      code: "INSUFFICIENT_FUNDS",
      message: "Insufficient funds for this transaction",
    };
  }
  if (lower.includes("network") || lower.includes("chain")) {
    return {
      code: "NETWORK_ERROR",
      message: "Network mismatch or network error occurred",
    };
  }
  if (lower.includes("metamask") || lower.includes("provider")) {
    return { code: "PROVIDER_ERROR", message };
  }

  return { code: "UNKNOWN", message };
}

function getContracts(providerOrSigner: BrowserProvider | ethers.Signer) {
  const { carbonAddress, marketplaceAddress } = getContractAddresses();

  return {
    carbonContract: new Contract(
      carbonAddress,
      CARBON_CREDIT_ABI,
      providerOrSigner,
    ),
    marketplaceContract: new Contract(
      marketplaceAddress,
      MARKETPLACE_ABI,
      providerOrSigner,
    ),
  };
}

async function waitForReceipt(tx: ContractTransactionResponse) {
  const receipt = await tx.wait();
  if (!receipt) {
    throw new Error("Transaction receipt unavailable");
  }
  return receipt;
}

export async function connectWallet(): Promise<WalletConnection> {
  try {
    if (isMockBlockchainEnabled()) {
      const mockProvider = new BrowserProvider({
        request: async ({ method }: { method: string }) => {
          if (method === "eth_requestAccounts" || method === "eth_accounts") {
            return [getMockAddress()];
          }
          if (method === "eth_chainId") {
            return `0x${SEPOLIA_CHAIN_ID.toString(16)}`;
          }
          return null;
        },
      } as never);

      return {
        address: getMockAddress(),
        provider: mockProvider,
        chainId: SEPOLIA_CHAIN_ID,
      };
    }

    const ethereum = getEthereum();
    await ethereum.request({ method: "eth_requestAccounts" });

    const provider = new BrowserProvider(ethereum as never);
    const signer = await provider.getSigner();
    const address = await signer.getAddress();
    const network = await provider.getNetwork();

    return {
      address,
      provider,
      chainId: Number(network.chainId),
    };
  } catch (error) {
    const parsed = parseTxError(error);
    throw new Error(parsed.message);
  }
}

export async function mintCarbonCredit(
  activityType: ActivityType,
  carbonTons: number,
  verificationHash: string,
): Promise<MintResult> {
  try {
    if (isMockBlockchainEnabled()) {
      await waitMockConfirmation();
      const tokenId = String(Math.floor(Math.random() * 100000));
      const credit: MockCredit = {
        tokenId,
        balance: "1",
        activityType: ACTIVITY_MAP[activityType],
        carbonTons: String(Math.max(1, Math.floor(carbonTons))),
        verificationHash: normalizeVerificationHash(verificationHash),
        issuedAt: String(Math.floor(Date.now() / 1000)),
        verifiedBy: "0xMockVerifier000000000000000000000000000000",
        isFraudFlagged: false,
        owner: getMockAddress(),
      };
      const existing = readMockJson<MockCredit[]>(MOCK_CREDITS_KEY, []);
      writeMockJson(MOCK_CREDITS_KEY, [credit, ...existing]);
      return { txHash: `0x${randomHex(32)}`, tokenId };
    }

    const { provider, address } = await connectWallet();
    const signer = await provider.getSigner();
    const { carbonContract } = getContracts(signer);

    const tx = (await carbonContract.mintCredit(
      address,
      ACTIVITY_MAP[activityType],
      BigInt(Math.max(1, Math.floor(carbonTons))),
      normalizeVerificationHash(verificationHash),
    )) as ContractTransactionResponse;

    const receipt = await waitForReceipt(tx);

    let tokenId = "0";
    for (const log of receipt.logs) {
      try {
        const parsed = carbonContract.interface.parseLog(log);
        if (parsed && parsed.name === "CreditMinted") {
          tokenId = parsed.args.tokenId.toString();
          break;
        }
      } catch {
        continue;
      }
    }

    return { txHash: receipt.hash, tokenId };
  } catch (error) {
    const parsed = parseTxError(error);
    throw new Error(parsed.message);
  }
}

export async function listOnMarketplace(
  tokenId: string | number,
  priceEth: string,
): Promise<ListingResult> {
  try {
    if (isMockBlockchainEnabled()) {
      await waitMockConfirmation();
      const listingId = String(Math.floor(Math.random() * 100000));
      const listing: MockListing = {
        listingId,
        tokenId: String(tokenId),
        seller: getMockAddress(),
        priceEth,
        status: "ACTIVE",
        priceWei: parseEther(priceEth).toString(),
      };
      const listings = readMockJson<MockListing[]>(MOCK_LISTINGS_KEY, []);
      writeMockJson(MOCK_LISTINGS_KEY, [listing, ...listings]);
      return { txHash: `0x${randomHex(32)}`, listingId };
    }

    const { provider } = await connectWallet();
    const signer = await provider.getSigner();
    const { marketplaceContract } = getContracts(signer);

    const tx = (await marketplaceContract.createListing(
      BigInt(tokenId),
      parseEther(priceEth),
    )) as ContractTransactionResponse;

    const receipt = await waitForReceipt(tx);

    // Some marketplace contracts return listing ID in logs, but this is contract-specific.
    // We return tx hash and a best-effort fallback listing ID.
    return {
      txHash: receipt.hash,
      listingId: tokenId.toString(),
    };
  } catch (error) {
    const parsed = parseTxError(error);
    throw new Error(parsed.message);
  }
}

export async function buyCredit(
  listingId: string | number,
): Promise<{ txHash: string }> {
  try {
    if (isMockBlockchainEnabled()) {
      await waitMockConfirmation();
      const listings = readMockJson<MockListing[]>(MOCK_LISTINGS_KEY, []);
      const updated = listings.map((listing) =>
        listing.listingId === String(listingId)
          ? { ...listing, status: "SOLD" }
          : listing,
      );
      writeMockJson(MOCK_LISTINGS_KEY, updated);
      return { txHash: `0x${randomHex(32)}` };
    }

    const { provider } = await connectWallet();
    const signer = await provider.getSigner();
    const { marketplaceContract } = getContracts(signer);

    const listing = await marketplaceContract.getListing(BigInt(listingId));
    const priceWei = listing?.priceWei ?? listing?.price ?? listing?.[3];
    if (typeof priceWei === "undefined") {
      throw new Error("Unable to resolve listing price");
    }

    const tx = (await marketplaceContract.buyListing(BigInt(listingId), {
      value: BigInt(priceWei),
    })) as ContractTransactionResponse;

    const receipt = await waitForReceipt(tx);
    return { txHash: receipt.hash };
  } catch (error) {
    const parsed = parseTxError(error);
    throw new Error(parsed.message);
  }
}

export async function getCreditsByWallet(
  address: string,
): Promise<CreditItem[]> {
  try {
    if (isMockBlockchainEnabled()) {
      const credits = readMockJson<MockCredit[]>(MOCK_CREDITS_KEY, []);
      return credits.filter(
        (credit) => credit.owner.toLowerCase() === address.toLowerCase(),
      );
    }

    const ethereum = getEthereum();
    const provider = new BrowserProvider(ethereum as never);
    const { carbonContract } = getContracts(provider);

    const mintEvents = await carbonContract.queryFilter(
      carbonContract.filters.CreditMinted(null, address),
    );
    const tokenIds: string[] = Array.from(
      new Set(
        mintEvents
          .filter((event): event is EventLog => "args" in event)
          .map((event) => event.args.tokenId.toString()),
      ),
    );

    const credits = await Promise.all(
      tokenIds.map(async (tokenId): Promise<CreditItem | null> => {
        try {
          const balance = await carbonContract.balanceOf(
            address,
            BigInt(tokenId),
          );
          if (balance === 0n) {
            return null;
          }

          const credit = await carbonContract.getCredit(BigInt(tokenId));

          return {
            tokenId,
            balance: balance.toString(),
            activityType: Number(credit.activityType ?? credit[0]),
            carbonTons: (credit.carbonTons ?? credit[1]).toString(),
            verificationHash: (credit.verificationHash ?? credit[2]).toString(),
            issuedAt: (credit.issuedAt ?? credit[3]).toString(),
            verifiedBy: (credit.verifiedBy ?? credit[4]).toString(),
            isFraudFlagged: Boolean(credit.isFraudFlagged ?? credit[5]),
          };
        } catch {
          return null;
        }
      }),
    );

    return credits.filter((item): item is CreditItem => item !== null);
  } catch (error) {
    const parsed = parseTxError(error);
    throw new Error(parsed.message);
  }
}

export async function getMarketplaceListings(): Promise<MarketplaceListing[]> {
  try {
    if (isMockBlockchainEnabled()) {
      const listings = readMockJson<MockListing[]>(MOCK_LISTINGS_KEY, []);
      return listings.filter((listing) => listing.status === "ACTIVE");
    }

    const ethereum = getEthereum();
    const provider = new BrowserProvider(ethereum as never);
    const { marketplaceContract } = getContracts(provider);

    const listings = await marketplaceContract.getActiveListings();
    return (listings as Array<Record<string, unknown>>).map((item) => {
      const listingId = (item.id ?? item[0] ?? "0") as bigint | string;
      const tokenId = (item.tokenId ?? item[1] ?? "0") as bigint | string;
      const seller = (item.seller ?? item[2] ?? "") as string;
      const priceWei = (item.priceWei ?? item[3] ?? 0n) as bigint;
      const statusRaw = (item.status ?? item[4] ?? 0) as bigint | number;

      return {
        listingId: listingId.toString(),
        tokenId: tokenId.toString(),
        seller,
        priceEth: ethers.formatEther(priceWei),
        status: formatMockStatus(statusRaw),
      };
    });
  } catch (error) {
    const parsed = parseTxError(error);
    throw new Error(parsed.message);
  }
}

export function isMetaMaskInstalled(): boolean {
  if (isMockBlockchainEnabled()) return true;
  if (typeof window === "undefined") return false;
  return Boolean(
    (window as Window & { ethereum?: EthereumProviderLike }).ethereum,
  );
}
