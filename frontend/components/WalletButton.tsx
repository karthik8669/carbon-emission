"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ChevronDown, LogOut, Wallet } from "lucide-react";

import { useWallet } from "@/hooks/useWallet";

function truncateAddress(address: string): string {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export function WalletButton() {
  const [mounted, setMounted] = useState(false);
  const {
    isConnected,
    address,
    balance,
    isLoading,
    connect,
    disconnect,
    switchToSepolia,
    isSepolia,
    isMetaMaskInstalled,
    isMockMode,
  } = useWallet();

  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    function handleClickOutside(event: MouseEvent) {
      if (!menuRef.current) return;
      if (!menuRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    window.addEventListener("mousedown", handleClickOutside);
    return () => window.removeEventListener("mousedown", handleClickOutside);
  }, [mounted]);

  const displayAddress = useMemo(
    () => (address ? truncateAddress(address) : ""),
    [address],
  );

  const handleDisconnect = () => {
    disconnect();
    setOpen(false);
  };

  if (!mounted) {
    return <div className="h-10 w-32 rounded-md bg-gray-700 animate-pulse" />;
  }

  if (!isMetaMaskInstalled) {
    return (
      <a
        href="https://metamask.io/download/"
        target="_blank"
        rel="noreferrer"
        className="inline-flex h-10 items-center rounded-md bg-gradient-to-r from-emerald-400 to-cyan-400 px-4 text-sm font-semibold text-slate-950"
      >
        Install MetaMask
      </a>
    );
  }

  if (!isConnected) {
    return (
      <button
        type="button"
        onClick={() => void connect()}
        disabled={isLoading}
        className="inline-flex h-10 items-center gap-2 rounded-md bg-gradient-to-r from-emerald-400 to-cyan-400 px-4 text-sm font-semibold text-slate-950 transition hover:opacity-90 disabled:opacity-60"
      >
        <Wallet className="h-4 w-4" />
        {isLoading ? "Connecting..." : "Connect Wallet"}
      </button>
    );
  }

  return (
    <div className="relative" ref={menuRef}>
      {!isSepolia ? (
        <button
          type="button"
          onClick={() => void switchToSepolia()}
          disabled={isLoading}
          className="mb-2 inline-flex items-center gap-2 rounded-md border border-amber-400/40 bg-amber-500/15 px-3 py-1 text-xs text-amber-200 transition hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-70"
        >
          <AlertTriangle className="h-3.5 w-3.5" />
          {isLoading
            ? "Switching to Sepolia..."
            : "Wrong network: switch to Sepolia"}
        </button>
      ) : null}

      <div className="inline-flex h-10 items-center rounded-md border border-white/20 bg-white/5 text-sm text-slate-100">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="inline-flex h-full items-center gap-2 px-3 hover:bg-white/10"
        >
          <span>{displayAddress}</span>
          <span className="text-emerald-300">{balance} ETH</span>
          <ChevronDown className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={handleDisconnect}
          aria-label="Disconnect wallet"
          title="Disconnect wallet"
          className="grid h-full w-10 place-items-center border-l border-white/15 text-rose-300 hover:bg-rose-500/15"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>

      {open ? (
        <div className="absolute right-0 z-50 mt-2 w-48 rounded-xl border border-white/15 bg-[#0d1428] p-2 shadow-xl backdrop-blur-xl">
          {isMockMode ? (
            <p className="mb-2 rounded-md border border-cyan-300/40 bg-cyan-500/15 px-2 py-1 text-[11px] text-cyan-200">
              Demo mode: Mock blockchain enabled
            </p>
          ) : null}
          <Link
            href="/dashboard"
            onClick={() => setOpen(false)}
            className="block rounded-md px-3 py-2 text-sm text-slate-200 hover:bg-white/10"
          >
            View Profile
          </Link>
          <Link
            href="/dashboard"
            onClick={() => setOpen(false)}
            className="block rounded-md px-3 py-2 text-sm text-slate-200 hover:bg-white/10"
          >
            My Credits
          </Link>
          <button
            type="button"
            onClick={handleDisconnect}
            className="mt-1 block w-full rounded-md px-3 py-2 text-left text-sm text-rose-300 hover:bg-rose-500/15"
          >
            Disconnect
          </button>
        </div>
      ) : null}
    </div>
  );
}
