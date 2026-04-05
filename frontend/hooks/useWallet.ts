"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { BrowserProvider, ethers } from "ethers";
import { toast } from "sonner";

import {
  SEPOLIA_CHAIN_ID,
  buyCredit,
  connectWallet,
  getCreditsByWallet,
  getMarketplaceListings,
  isMockBlockchainEnabled,
  isMetaMaskInstalled,
  listOnMarketplace,
  mintCarbonCredit,
  type ActivityType,
  type CreditItem,
  type MarketplaceListing,
} from "@/lib/blockchain";

type WalletState = {
  isConnected: boolean;
  isLoading: boolean;
  address: string | null;
  balance: string;
  error: string | null;
  chainId: number | null;
};

type EthereumWithEvents = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, handler: (...args: unknown[]) => void) => void;
  removeListener?: (
    event: string,
    handler: (...args: unknown[]) => void,
  ) => void;
};

const STORAGE_KEY = "carbonshield_wallet_connected";

export function useWallet() {
  const [state, setState] = useState<WalletState>({
    isConnected: false,
    isLoading: false,
    address: null,
    balance: "0.00",
    error: null,
    chainId: null,
  });

  const setError = useCallback((message: string) => {
    setState((prev) => ({ ...prev, error: message }));
    toast.error(message);
  }, []);

  const refreshBalance = useCallback(async (address: string) => {
    try {
      if (isMockBlockchainEnabled()) {
        return "100.0000";
      }
      const ethereum = (window as Window & { ethereum?: EthereumWithEvents })
        .ethereum;
      if (!ethereum) return "0.00";
      const provider = new BrowserProvider(ethereum as never);
      const balanceWei = await provider.getBalance(address);
      return Number(ethers.formatEther(balanceWei)).toFixed(4);
    } catch {
      return "0.00";
    }
  }, []);

  const handleConnect = useCallback(async () => {
    setState((prev) => ({ ...prev, isLoading: true, error: null }));
    try {
      if (!isMetaMaskInstalled()) {
        const message =
          "MetaMask is not installed. Please install MetaMask to continue.";
        setError(message);
        return;
      }

      const result = await connectWallet();
      const balance = await refreshBalance(result.address);

      setState({
        isConnected: true,
        isLoading: false,
        address: result.address,
        balance,
        error: null,
        chainId: result.chainId,
      });

      localStorage.setItem(STORAGE_KEY, "1");
      toast.success("Wallet connected successfully");

      if (result.chainId !== SEPOLIA_CHAIN_ID) {
        toast.warning(
          "Wrong network detected. Please switch to Sepolia testnet.",
        );
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to connect wallet";
      setState((prev) => ({ ...prev, isLoading: false }));
      setError(message);
    }
  }, [refreshBalance, setError]);

  const disconnect = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setState({
      isConnected: false,
      isLoading: false,
      address: null,
      balance: "0.00",
      error: null,
      chainId: null,
    });
    toast.message("Wallet disconnected");
  }, []);

  const switchToSepolia = useCallback(async () => {
    if (isMockBlockchainEnabled()) {
      setState((prev) => ({
        ...prev,
        chainId: SEPOLIA_CHAIN_ID,
        error: null,
      }));
      toast.success("Switched to Sepolia testnet");
      return;
    }

    if (typeof window === "undefined") return;
    const ethereum = (window as Window & { ethereum?: EthereumWithEvents })
      .ethereum;
    if (!ethereum) {
      setError("MetaMask is not installed");
      return;
    }

    setState((prev) => ({ ...prev, isLoading: true, error: null }));
    try {
      const sepoliaHex = `0x${SEPOLIA_CHAIN_ID.toString(16)}`;

      try {
        await ethereum.request({
          method: "wallet_switchEthereumChain",
          params: [{ chainId: sepoliaHex }],
        });
      } catch (switchError) {
        const errorCode = (switchError as { code?: number }).code;
        if (errorCode !== 4902) {
          throw switchError;
        }

        await ethereum.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: sepoliaHex,
              chainName: "Sepolia Test Network",
              nativeCurrency: {
                name: "SepoliaETH",
                symbol: "ETH",
                decimals: 18,
              },
              rpcUrls: ["https://rpc.sepolia.org"],
              blockExplorerUrls: ["https://sepolia.etherscan.io"],
            },
          ],
        });
      }

      const provider = new BrowserProvider(ethereum as never);
      const network = await provider.getNetwork();
      const chainId = Number(network.chainId);
      const accounts = (await ethereum.request({
        method: "eth_accounts",
      })) as string[];
      const activeAddress = accounts[0] ?? null;
      const balance = activeAddress
        ? await refreshBalance(activeAddress)
        : "0.00";

      setState((prev) => ({
        ...prev,
        isLoading: false,
        address: activeAddress ?? prev.address,
        balance: activeAddress ? balance : prev.balance,
        chainId,
        error: null,
      }));

      if (chainId === SEPOLIA_CHAIN_ID) {
        toast.success("Switched to Sepolia testnet");
      } else {
        toast.warning("Please select Sepolia testnet in MetaMask.");
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to switch network";
      setState((prev) => ({ ...prev, isLoading: false }));
      setError(message);
    }
  }, [refreshBalance, setError]);

  const reconnectSilently = useCallback(async () => {
    if (typeof window === "undefined") return;
    if (!isMetaMaskInstalled() && !isMockBlockchainEnabled()) return;
    if (!localStorage.getItem(STORAGE_KEY)) return;

    try {
      if (isMockBlockchainEnabled()) {
        const result = await connectWallet();
        const balance = await refreshBalance(result.address);
        setState((prev) => ({
          ...prev,
          isConnected: true,
          address: result.address,
          balance,
          chainId: result.chainId,
          error: null,
        }));
        return;
      }

      const ethereum = (window as Window & { ethereum?: EthereumWithEvents })
        .ethereum;
      if (!ethereum) return;

      const accounts = (await ethereum.request({
        method: "eth_accounts",
      })) as string[];
      if (!accounts.length) return;

      const provider = new BrowserProvider(ethereum as never);
      const network = await provider.getNetwork();
      const address = accounts[0];
      const balance = await refreshBalance(address);

      setState((prev) => ({
        ...prev,
        isConnected: true,
        address,
        balance,
        chainId: Number(network.chainId),
        error: null,
      }));
    } catch {
      // Intentionally silent during passive reconnect.
    }
  }, [refreshBalance]);

  useEffect(() => {
    void reconnectSilently();
  }, [reconnectSilently]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const ethereum = (window as Window & { ethereum?: EthereumWithEvents })
      .ethereum;
    if (!ethereum?.on || !ethereum?.removeListener) return;

    const handleAccountsChanged = (accountsRaw: unknown) => {
      const accounts = Array.isArray(accountsRaw)
        ? (accountsRaw as string[])
        : [];
      if (!accounts.length) {
        disconnect();
        return;
      }

      const address = accounts[0];
      void refreshBalance(address).then((balance) => {
        setState((prev) => ({
          ...prev,
          isConnected: true,
          address,
          balance,
        }));
      });
    };

    const handleChainChanged = (chainIdHex: unknown) => {
      const parsed =
        typeof chainIdHex === "string" ? parseInt(chainIdHex, 16) : null;
      setState((prev) => ({ ...prev, chainId: parsed }));
      if (parsed !== SEPOLIA_CHAIN_ID) {
        toast.warning("Network changed. Please use Sepolia testnet.");
      }
    };

    ethereum.on("accountsChanged", handleAccountsChanged);
    ethereum.on("chainChanged", handleChainChanged);

    return () => {
      ethereum.removeListener?.("accountsChanged", handleAccountsChanged);
      ethereum.removeListener?.("chainChanged", handleChainChanged);
    };
  }, [disconnect, refreshBalance]);

  const withLoading = useCallback(
    async <T>(work: () => Promise<T>): Promise<T> => {
      setState((prev) => ({ ...prev, isLoading: true, error: null }));
      try {
        const result = await work();
        setState((prev) => ({ ...prev, isLoading: false }));
        return result;
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Unexpected blockchain error";
        setState((prev) => ({ ...prev, isLoading: false, error: message }));
        toast.error(message);
        throw error;
      }
    },
    [],
  );

  const walletActions = useMemo(
    () => ({
      connect: handleConnect,
      disconnect,
      switchToSepolia,
      mintCarbonCredit: (
        activityType: ActivityType,
        carbonTons: number,
        verificationHash: string,
      ) =>
        withLoading(async () => {
          const result = await mintCarbonCredit(
            activityType,
            carbonTons,
            verificationHash,
          );
          toast.success(`Credit minted: token ${result.tokenId}`);
          return result;
        }),
      listOnMarketplace: (tokenId: string | number, priceEth: string) =>
        withLoading(async () => {
          const result = await listOnMarketplace(tokenId, priceEth);
          toast.success("Listing created on marketplace");
          return result;
        }),
      buyCredit: (listingId: string | number) =>
        withLoading(async () => {
          const result = await buyCredit(listingId);
          toast.success("Purchase completed successfully");
          return result;
        }),
      getCreditsByWallet: (address: string): Promise<CreditItem[]> =>
        withLoading(async () => {
          const result = await getCreditsByWallet(address);
          return result;
        }),
      getMarketplaceListings: (): Promise<MarketplaceListing[]> =>
        withLoading(async () => {
          const result = await getMarketplaceListings();
          return result;
        }),
    }),
    [disconnect, handleConnect, switchToSepolia, withLoading],
  );

  return {
    ...state,
    isSepolia: state.chainId === SEPOLIA_CHAIN_ID,
    isMetaMaskInstalled: isMetaMaskInstalled() || isMockBlockchainEnabled(),
    isMockMode: isMockBlockchainEnabled(),
    ...walletActions,
  };
}
