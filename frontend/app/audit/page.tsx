"use client";

import { useMemo, useState } from "react";

import { useMutation } from "@tanstack/react-query";
import Editor from "@monaco-editor/react";
import { motion } from "framer-motion";
import { ChevronDown, ChevronUp, FileDown, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { auditContract } from "@/lib/api";
import type { ContractAuditResult } from "@/lib/types";

const SAMPLE_CONTRACT = `pragma solidity ^0.7.6;

contract CarbonVault {
    mapping(address => uint256) public balances;
    address public owner = 0x1234567890abcdef1234567890abcdef12345678;

    function deposit() external payable {
        balances[msg.sender] += msg.value;
    }

    function withdraw(uint256 amount) public {
        require(tx.origin == msg.sender, "Not allowed");
        require(balances[msg.sender] >= amount, "low balance");
        (bool ok,) = msg.sender.call{value: amount}("");
        require(ok, "failed");
        balances[msg.sender] -= amount;
    }

    function destroy() external {
        selfdestruct(msg.sender);
    }
}`;

const SEVERITY_ORDER: Record<string, number> = {
  CRITICAL: 5,
  HIGH: 4,
  MEDIUM: 3,
  LOW: 2,
  INFO: 1,
};

function scorePalette(score: number): {
  ring: string;
  text: string;
  label: string;
} {
  if (score > 80) {
    return {
      ring: "conic-gradient(#22c55e 360deg, #11361e 0deg)",
      text: "text-emerald-200",
      label: "Secure",
    };
  }
  if (score >= 50) {
    return {
      ring: "conic-gradient(#f59e0b 360deg, #3b2b0f 0deg)",
      text: "text-amber-100",
      label: "Needs Work",
    };
  }
  return {
    ring: "conic-gradient(#ef4444 360deg, #351315 0deg)",
    text: "text-rose-100",
    label: "Unsafe",
  };
}

function severityBadgeVariant(
  severity: string,
): "danger" | "warning" | "default" | "muted" {
  const value = severity.toUpperCase();
  if (value === "CRITICAL" || value === "HIGH") {
    return "danger";
  }
  if (value === "MEDIUM") {
    return "warning";
  }
  if (value === "LOW") {
    return "default";
  }
  return "muted";
}

function decodeBase64Pdf(base64: string): Blob {
  const binaryString = atob(base64);
  const length = binaryString.length;
  const bytes = new Uint8Array(length);
  for (let index = 0; index < length; index += 1) {
    bytes[index] = binaryString.charCodeAt(index);
  }
  return new Blob([bytes], { type: "application/pdf" });
}

export default function AuditPage() {
  const [contractName, setContractName] = useState("CarbonVault");
  const [solidityCode, setSolidityCode] = useState(SAMPLE_CONTRACT);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const mutation = useMutation({
    mutationFn: auditContract,
    onSuccess: () => {
      toast.success("AI contract audit completed");
    },
    onError: (error: Error) => {
      toast.error(error.message || "Audit failed");
    },
  });

  const result = mutation.data;
  const orderedFindings = useMemo(() => {
    const findings = result?.findings ?? [];
    return [...findings].sort((left, right) => {
      const lhs = SEVERITY_ORDER[left.severity.toUpperCase()] ?? 0;
      const rhs = SEVERITY_ORDER[right.severity.toUpperCase()] ?? 0;
      return rhs - lhs;
    });
  }, [result]);

  const palette = scorePalette(result?.audit_score ?? 0);

  const runAudit = () => {
    mutation.mutate({
      solidityCode,
      contractName,
    });
  };

  const downloadReport = (data: ContractAuditResult) => {
    const blob = decodeBase64Pdf(data.report_pdf_base64);
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = data.report_filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-[#06070a] px-4 py-6 text-slate-100 md:px-8">
      <div className="mx-auto max-w-[1600px]">
        <div className="mb-6 flex flex-col gap-2">
          <p className="text-xs uppercase tracking-[0.28em] text-cyan-300/80">
            CarbonShield Security Pipeline
          </p>
          <h1 className="text-3xl font-semibold tracking-wide text-cyan-50">
            AI Smart Contract Security Auditor
          </h1>
          <p className="text-sm text-slate-300">
            Paste Solidity code to run static checks + AI expert audit before
            any deployment on CarbonShield.
          </p>
        </div>

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <Card
            id="demo-audit-editor"
            className="border-cyan-600/40 bg-slate-950/80"
          >
            <CardHeader>
              <CardTitle className="text-cyan-100">Contract Input</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label
                  htmlFor="contractName"
                  className="mb-2 block text-xs uppercase tracking-[0.2em] text-slate-300"
                >
                  Contract Name
                </label>
                <input
                  id="contractName"
                  value={contractName}
                  onChange={(event) => setContractName(event.target.value)}
                  className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm outline-none transition focus:border-cyan-400"
                  placeholder="CarbonCreditNFT"
                />
              </div>

              <div className="overflow-hidden rounded-lg border border-slate-800">
                <Editor
                  height="560px"
                  language="sol"
                  value={solidityCode}
                  onChange={(value) => setSolidityCode(value ?? "")}
                  theme="vs-dark"
                  options={{
                    minimap: { enabled: false },
                    fontSize: 13,
                    lineNumbers: "on",
                    roundedSelection: false,
                    automaticLayout: true,
                    scrollBeyondLastLine: false,
                  }}
                />
              </div>

              <Button
                onClick={runAudit}
                disabled={mutation.isPending || !solidityCode.trim()}
                className="w-full"
              >
                {mutation.isPending
                  ? "Scanning for vulnerabilities..."
                  : "Run AI Audit"}
              </Button>
            </CardContent>
          </Card>

          <div className="space-y-4">
            <Card className="border-indigo-500/40 bg-slate-950/80">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-indigo-100">Audit Result</CardTitle>
                {result && (
                  <Button
                    variant="outline"
                    className="border-indigo-400/50 bg-indigo-500/10 text-indigo-100 hover:bg-indigo-500/20"
                    onClick={() => downloadReport(result)}
                  >
                    <FileDown className="mr-2 h-4 w-4" />
                    Download Audit Report
                  </Button>
                )}
              </CardHeader>
              <CardContent>
                {!result ? (
                  <p className="text-sm text-slate-300">
                    Run an audit to see score, findings, and deployment
                    recommendation.
                  </p>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-center gap-4">
                      <div
                        className="h-24 w-24 rounded-full"
                        style={{
                          background: palette.ring.replace(
                            "360deg",
                            `${Math.max(1, Math.min(100, result.audit_score)) * 3.6}deg`,
                          ),
                        }}
                      >
                        <div className="m-[6px] flex h-[84px] w-[84px] flex-col items-center justify-center rounded-full bg-[#080a10]">
                          <span
                            className={`text-2xl font-semibold ${palette.text}`}
                          >
                            {result.audit_score}
                          </span>
                          <span className="text-[10px] uppercase text-slate-400">
                            /100
                          </span>
                        </div>
                      </div>

                      <div>
                        <p className="text-sm text-slate-300">
                          Overall posture
                        </p>
                        <p className={`text-xl font-medium ${palette.text}`}>
                          {palette.label}
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          Recommendation: {result.recommendation}
                        </p>
                      </div>
                    </div>

                    {result.audit_score > 85 && (
                      <div className="flex items-center gap-2 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-emerald-200">
                        <ShieldCheck className="h-4 w-4" />
                        <span className="text-sm">
                          Contract is APPROVED for CarbonShield
                        </span>
                      </div>
                    )}

                    {result.meta.gpt_error && (
                      <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                        GPT audit fallback: static analysis results shown; AI
                        detail pass could not complete.
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="border-slate-700 bg-slate-950/80">
              <CardHeader>
                <CardTitle className="text-slate-100">
                  Findings ({orderedFindings.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                {orderedFindings.length === 0 ? (
                  <p className="text-sm text-slate-400">
                    No findings detected yet.
                  </p>
                ) : (
                  <div className="max-h-[560px] space-y-3 overflow-y-auto pr-1">
                    {orderedFindings.map((finding, index) => {
                      const key = `${finding.vulnerability_type}-${finding.line_reference}-${index}`;
                      const isOpen = expanded[key] ?? false;
                      return (
                        <motion.div
                          key={key}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="rounded-md border border-slate-700 bg-slate-900/80"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setExpanded((prev) => ({
                                ...prev,
                                [key]: !isOpen,
                              }))
                            }
                            className="flex w-full items-center justify-between px-3 py-2 text-left"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <Badge
                                  variant={severityBadgeVariant(
                                    finding.severity,
                                  )}
                                >
                                  {finding.severity}
                                </Badge>
                                <span className="text-sm text-slate-100">
                                  {finding.vulnerability_type}
                                </span>
                              </div>
                              <p className="mt-1 text-xs text-slate-400">
                                {finding.line_reference}
                              </p>
                            </div>
                            {isOpen ? (
                              <ChevronUp className="h-4 w-4 text-slate-300" />
                            ) : (
                              <ChevronDown className="h-4 w-4 text-slate-300" />
                            )}
                          </button>

                          {isOpen && (
                            <div className="border-t border-slate-700 px-3 py-3 text-sm text-slate-200">
                              <p>
                                <span className="font-medium text-slate-100">
                                  Description:
                                </span>{" "}
                                {finding.description}
                              </p>
                              <p className="mt-2">
                                <span className="font-medium text-slate-100">
                                  Exploit Scenario:
                                </span>{" "}
                                {finding.exploit_scenario}
                              </p>
                              <p className="mt-2">
                                <span className="font-medium text-slate-100">
                                  Fix:
                                </span>{" "}
                                {finding.fix}
                              </p>
                            </div>
                          )}
                        </motion.div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
