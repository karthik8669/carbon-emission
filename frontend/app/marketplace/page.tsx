"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, Leaf, Sun, TreePine, Wind } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { fetchMarketplaceData } from "@/lib/api";
import type { MarketCredit } from "@/lib/types";

const typeIcon = {
  TREE_PLANTING: TreePine,
  SOLAR: Sun,
  WIND: Wind,
  REFORESTATION: Leaf,
};

export default function MarketplacePage() {
  const query = useQuery({
    queryKey: ["marketplace"],
    queryFn: fetchMarketplaceData,
  });
  const [selectedType, setSelectedType] = useState<
    "ALL" | MarketCredit["type"]
  >("ALL");
  const [minPrice, setMinPrice] = useState(0);
  const [maxPrice, setMaxPrice] = useState(999);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [buying, setBuying] = useState<MarketCredit | null>(null);
  const [txnState, setTxnState] = useState("idle");

  const filtered = useMemo(
    () =>
      (query.data ?? []).filter((credit) => {
        if (selectedType !== "ALL" && credit.type !== selectedType)
          return false;
        if (credit.price < minPrice || credit.price > maxPrice) return false;
        if (verifiedOnly && !credit.verified) return false;
        return true;
      }),
    [query.data, selectedType, minPrice, maxPrice, verifiedOnly],
  );

  async function runMetamaskFlow() {
    setTxnState("requesting_wallet");
    try {
      const provider = (
        window as Window & {
          ethereum?: {
            request: (args: {
              method: string;
              params?: unknown[];
            }) => Promise<unknown>;
          };
        }
      ).ethereum;
      if (!provider) throw new Error("MetaMask not found");
      await provider.request({ method: "eth_requestAccounts" });
      setTxnState("awaiting_signature");
      await provider.request({
        method: "eth_sendTransaction",
        params: [
          {
            from: "0x0000000000000000000000000000000000000000",
            to: "0x0000000000000000000000000000000000000000",
            value: "0x0",
          },
        ],
      });
      setTxnState("complete");
    } catch {
      setTxnState("failed");
    }
  }

  return (
    <AppShell title="Marketplace">
      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-4">
          <select
            className="h-10 rounded-md border border-white/15 bg-slate-950/60 px-3 text-sm"
            value={selectedType}
            onChange={(e) =>
              setSelectedType(e.target.value as "ALL" | MarketCredit["type"])
            }
          >
            <option value="ALL">All Types</option>
            <option value="TREE_PLANTING">Tree Planting</option>
            <option value="SOLAR">Solar</option>
            <option value="WIND">Wind</option>
            <option value="REFORESTATION">Reforestation</option>
          </select>
          <Input
            type="number"
            value={minPrice}
            onChange={(e) => setMinPrice(Number(e.target.value))}
            placeholder="Min price"
          />
          <Input
            type="number"
            value={maxPrice}
            onChange={(e) => setMaxPrice(Number(e.target.value))}
            placeholder="Max price"
          />
          <label className="flex items-center gap-2 rounded-md border border-white/15 bg-white/5 px-3 text-sm">
            <input
              type="checkbox"
              checked={verifiedOnly}
              onChange={(e) => setVerifiedOnly(e.target.checked)}
            />
            Verified only
          </label>
        </CardContent>
      </Card>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {query.isLoading ? (
          <Card>
            <CardContent className="pt-6 text-sm text-slate-300">
              Loading marketplace data...
            </CardContent>
          </Card>
        ) : query.isError ? (
          <Card>
            <CardContent className="pt-6 text-sm text-amber-300">
              Marketplace API unavailable. Showing zero-result fallback.
            </CardContent>
          </Card>
        ) : (
          filtered.map((credit) => {
            const Icon = typeIcon[credit.type];
            return (
              <Card key={credit.id}>
                <CardHeader>
                  <CardTitle className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2">
                      <Icon className="h-5 w-5 text-emerald-300" />
                      {credit.type.replace("_", " ")}
                    </span>
                    {credit.verified ? (
                      <span className="inline-flex items-center gap-1 text-xs text-emerald-200">
                        <BadgeCheck className="h-4 w-4" /> Trust {credit.trust}
                      </span>
                    ) : (
                      <span className="text-xs text-amber-200">
                        Trust {credit.trust}
                      </span>
                    )}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-slate-300">
                    {credit.tons} tons CO2
                  </p>
                  <p className="mt-1 text-xl text-emerald-300">
                    ${credit.price}
                  </p>
                  <div className="mt-3 flex items-center justify-between">
                    <Badge variant={credit.verified ? "default" : "warning"}>
                      {credit.verified ? "Verified" : "Unverified"}
                    </Badge>
                    <Button onClick={() => setBuying(credit)}>Buy</Button>
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </section>

      {buying ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4">
          <Card className="w-full max-w-md">
            <CardHeader>
              <CardTitle>Buy Credit #{buying.id}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-slate-300">
                Confirm MetaMask transaction for {buying.tons} tons at $
                {buying.price}.
              </p>
              <p className="text-xs text-slate-400">
                Flow: Connect Wallet → Sign → Submit
              </p>
              <p className="text-xs text-emerald-300">Status: {txnState}</p>
              <div className="flex gap-2">
                <Button className="flex-1" onClick={runMetamaskFlow}>
                  Confirm in MetaMask
                </Button>
                <Button
                  className="flex-1"
                  variant="outline"
                  onClick={() => setBuying(null)}
                >
                  Cancel
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}
    </AppShell>
  );
}
