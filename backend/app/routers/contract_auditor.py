import base64
import json
import logging
import os
import re
import time
from datetime import datetime, timezone
from io import BytesIO
from typing import Any

import httpx
from fastapi import APIRouter
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/audit", tags=["contract_auditor"])

OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses"


class ContractAuditRequest(BaseModel):
    solidity_code: str = Field(..., min_length=10)
    contract_name: str = Field(..., min_length=1)


def _success_response(data: dict[str, Any], status_code: int = 200) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={
            "success": True,
            "status_code": status_code,
            "timestamp": int(time.time()),
            "data": data,
            "error": None,
        },
    )


def _error_response(
    code: str,
    message: str,
    status_code: int = 500,
    details: dict[str, Any] | None = None,
) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={
            "success": False,
            "status_code": status_code,
            "timestamp": int(time.time()),
            "data": None,
            "error": {
                "code": code,
                "message": message,
                "details": details or {},
            },
        },
    )


def _find_line_reference(content: str, pattern: str) -> str:
    match = re.search(pattern, content, flags=re.IGNORECASE | re.MULTILINE)
    if not match:
        return "approx. unknown"
    line_no = content[: match.start()].count("\n") + 1
    return f"approx. line {line_no}"


def _legacy_solidity_detected(content: str) -> bool:
    pragma = re.search(r"pragma\s+solidity\s+([^;]+);", content)
    if not pragma:
        return False
    version_spec = pragma.group(1)
    return "0.8" not in version_spec


def _extract_functions(content: str) -> list[tuple[str, str]]:
    results: list[tuple[str, str]] = []
    function_pattern = re.compile(
        r"function\s+(\w+)\s*\([^)]*\)[^{;]*\{([\s\S]*?)\}",
        flags=re.IGNORECASE,
    )
    for match in function_pattern.finditer(content):
        results.append((match.group(1), match.group(2)))
    return results


def _run_static_analysis(content: str) -> list[dict[str, Any]]:
    findings: list[dict[str, Any]] = []

    # Reentrancy heuristic: external call token before assignment/emit token in same function.
    for func_name, func_body in _extract_functions(content):
        call_match = re.search(r"\.(call|transfer|send)\s*\(|call\{", func_body)
        state_change_match = re.search(r"\b\w+\s*(\+=|-=|=)\s*|\bemit\b", func_body)
        if call_match and state_change_match and call_match.start() < state_change_match.start():
            findings.append(
                {
                    "severity": "HIGH",
                    "vulnerability_type": "reentrancy",
                    "line_reference": _find_line_reference(content, rf"function\s+{re.escape(func_name)}\b"),
                    "description": "External interaction appears before state updates in function flow.",
                    "exploit_scenario": "Attacker-controlled fallback could re-enter and drain funds before state updates.",
                    "fix": "Apply checks-effects-interactions pattern and/or nonReentrant guard.",
                    "source": "static-analysis",
                }
            )

    if _legacy_solidity_detected(content):
        arithmetic_match = re.search(r"\b\w+\s*=\s*\w+\s*[+\-*]\s*\w+", content)
        if arithmetic_match and "safemath" not in content.lower():
            findings.append(
                {
                    "severity": "MEDIUM",
                    "vulnerability_type": "integer-overflow",
                    "line_reference": _find_line_reference(content, r"\bpragma\s+solidity\b"),
                    "description": "Legacy Solidity pragma detected with arithmetic operations and no explicit overflow safeguards.",
                    "exploit_scenario": "Arithmetic overflow/underflow can manipulate balances or accounting values.",
                    "fix": "Upgrade to Solidity 0.8+ or use SafeMath in older compiler targets.",
                    "source": "static-analysis",
                }
            )

    sensitive_names = r"(mint|burn|pause|unpause|withdraw|transferOwnership|setAdmin|setOwner|upgrade)"
    access_issue_pattern = re.compile(
        rf"function\s+\w*{sensitive_names}\w*\s*\([^)]*\)\s*(public|external)(?![^{{;]*\b(onlyOwner|onlyRole|admin|owner)\b)",
        flags=re.IGNORECASE,
    )
    if access_issue_pattern.search(content):
        findings.append(
            {
                "severity": "HIGH",
                "vulnerability_type": "access-control",
                "line_reference": _find_line_reference(content, r"function\s+\w*(mint|burn|withdraw|setAdmin)"),
                "description": "Potentially privileged function appears externally accessible without explicit role restriction.",
                "exploit_scenario": "Unauthorized caller may execute sensitive admin actions.",
                "fix": "Restrict function with onlyOwner/onlyRole and explicit authorization checks.",
                "source": "static-analysis",
            }
        )

    if re.search(r"\bselfdestruct\b|\bsuicide\b", content, flags=re.IGNORECASE):
        findings.append(
            {
                "severity": "CRITICAL",
                "vulnerability_type": "selfdestruct",
                "line_reference": _find_line_reference(content, r"\bselfdestruct\b|\bsuicide\b"),
                "description": "Destructive opcode usage detected.",
                "exploit_scenario": "Compromised privileged key can permanently disable contract and redirect funds.",
                "fix": "Remove selfdestruct usage or gate behind strict timelock and governance process.",
                "source": "static-analysis",
            }
        )

    if re.search(r"\btx\.origin\b", content, flags=re.IGNORECASE):
        findings.append(
            {
                "severity": "HIGH",
                "vulnerability_type": "tx-origin-authentication",
                "line_reference": _find_line_reference(content, r"\btx\.origin\b"),
                "description": "tx.origin found in auth flow, susceptible to phishing proxy contracts.",
                "exploit_scenario": "Attacker contract tricks victim into triggering calls that pass tx.origin checks.",
                "fix": "Use msg.sender and role-based authorization instead of tx.origin.",
                "source": "static-analysis",
            }
        )

    for match in re.finditer(r"\b0x[a-fA-F0-9]{40}\b", content):
        line_no = content[: match.start()].count("\n") + 1
        findings.append(
            {
                "severity": "LOW",
                "vulnerability_type": "hardcoded-address",
                "line_reference": f"approx. line {line_no}",
                "description": "Hardcoded address detected, can create upgrade and governance rigidity risks.",
                "exploit_scenario": "Operational migration becomes blocked or silently centralizes control to fixed addresses.",
                "fix": "Use configurable constructor params or governed setter for address dependencies.",
                "source": "static-analysis",
            }
        )

    return findings


async def _run_gpt_audit(contract_name: str, solidity_code: str) -> list[dict[str, Any]]:
    api_key = os.getenv("OPENAI_API_KEY", "")
    if not api_key:
        raise ValueError("OPENAI_API_KEY is not configured")

    prompt = (
        "You are a senior smart contract security auditor (Certik/Trail of Bits level). "
        "Audit this Solidity contract for ALL security vulnerabilities. "
        "For each issue found, provide: "
        "- severity: CRITICAL/HIGH/MEDIUM/LOW/INFO "
        "- vulnerability_type: (reentrancy/overflow/access-control/etc) "
        "- line_reference: approximate location "
        "- description: what the vulnerability is "
        "- exploit_scenario: how an attacker could abuse it "
        "- fix: exact code fix recommendation "
        "Return as JSON array of findings. "
        f"Contract name: {contract_name}\n\n"
        "```solidity\n"
        f"{solidity_code}\n"
        "```"
    )

    payload = {
        "model": os.getenv("OPENAI_AUDIT_MODEL", "gpt-4.1"),
        "input": [
            {
                "role": "user",
                "content": [{"type": "input_text", "text": prompt}],
            }
        ],
        "text": {
            "format": {
                "type": "json_schema",
                "name": "contract_audit_findings",
                "schema": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "additionalProperties": False,
                        "properties": {
                            "severity": {
                                "type": "string",
                                "enum": ["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"],
                            },
                            "vulnerability_type": {"type": "string"},
                            "line_reference": {"type": "string"},
                            "description": {"type": "string"},
                            "exploit_scenario": {"type": "string"},
                            "fix": {"type": "string"},
                        },
                        "required": [
                            "severity",
                            "vulnerability_type",
                            "line_reference",
                            "description",
                            "exploit_scenario",
                            "fix",
                        ],
                    },
                },
            }
        },
    }

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }

    async with httpx.AsyncClient(timeout=70.0) as client:
        response = await client.post(OPENAI_RESPONSES_URL, headers=headers, json=payload)
        response.raise_for_status()
        raw = response.json()

    output_text = raw.get("output_text", "")
    if not output_text:
        return []

    parsed = json.loads(output_text)
    if not isinstance(parsed, list):
        return []

    for finding in parsed:
        finding["source"] = "gpt-audit"

    return parsed


def _severity_weight(severity: str) -> int:
    table = {
        "CRITICAL": 25,
        "HIGH": 15,
        "MEDIUM": 8,
        "LOW": 3,
        "INFO": 1,
    }
    return table.get(str(severity).upper(), 3)


def _calculate_audit_score(findings: list[dict[str, Any]]) -> int:
    penalty = sum(_severity_weight(finding.get("severity", "LOW")) for finding in findings)
    return max(0, min(100, 100 - penalty))


def _recommendation(score: int, findings: list[dict[str, Any]]) -> str:
    has_critical = any(str(finding.get("severity", "")).upper() == "CRITICAL" for finding in findings)
    if has_critical or score < 60:
        return "DO_NOT_DEPLOY"
    if score < 86:
        return "FIX_REQUIRED"
    return "DEPLOY_SAFE"


def _build_pdf_report(
    contract_name: str,
    score: int,
    recommendation: str,
    findings: list[dict[str, Any]],
) -> bytes:
    buffer = BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=letter)
    width, height = letter
    y = height - 48

    pdf.setFont("Helvetica-Bold", 16)
    pdf.drawString(48, y, "CarbonShield Smart Contract Security Audit")
    y -= 24

    pdf.setFont("Helvetica", 10)
    pdf.drawString(48, y, f"Contract: {contract_name}")
    y -= 14
    pdf.drawString(48, y, f"Generated UTC: {datetime.now(timezone.utc).isoformat()}")
    y -= 14
    pdf.drawString(48, y, f"Audit Score: {score}/100")
    y -= 14
    pdf.drawString(48, y, f"Recommendation: {recommendation}")
    y -= 22

    if not findings:
        pdf.setFont("Helvetica-Oblique", 10)
        pdf.drawString(48, y, "No findings reported by static analysis or AI audit.")
    else:
        for idx, finding in enumerate(findings, start=1):
            if y < 120:
                pdf.showPage()
                y = height - 48

            pdf.setFont("Helvetica-Bold", 11)
            pdf.drawString(48, y, f"{idx}. [{finding.get('severity', 'LOW')}] {finding.get('vulnerability_type', 'issue')}")
            y -= 14

            pdf.setFont("Helvetica", 9)
            for label in ["line_reference", "description", "exploit_scenario", "fix", "source"]:
                text = f"{label.replace('_', ' ').title()}: {finding.get(label, 'n/a')}"
                wrapped = text
                while wrapped:
                    segment = wrapped[:112]
                    wrapped = wrapped[112:]
                    pdf.drawString(58, y, segment)
                    y -= 11
                    if y < 120 and wrapped:
                        pdf.showPage()
                        y = height - 48
            y -= 6

    pdf.showPage()
    pdf.save()
    buffer.seek(0)
    return buffer.read()


@router.post("/contract")
async def audit_contract(payload: ContractAuditRequest) -> JSONResponse:
    try:
        solidity_code = payload.solidity_code.strip()
        contract_name = payload.contract_name.strip()
        if not solidity_code:
            return _error_response(
                code="EMPTY_CONTRACT_CODE",
                message="solidity_code cannot be empty.",
                status_code=400,
            )

        static_findings = _run_static_analysis(solidity_code)

        gpt_findings: list[dict[str, Any]] = []
        gpt_error: str | None = None
        try:
            gpt_findings = await _run_gpt_audit(contract_name=contract_name, solidity_code=solidity_code)
        except Exception as exc:
            logger.exception("GPT contract audit failed")
            gpt_error = str(exc)

        findings = static_findings + gpt_findings
        findings.sort(key=lambda finding: _severity_weight(str(finding.get("severity", "LOW"))), reverse=True)

        score = _calculate_audit_score(findings)
        recommendation = _recommendation(score, findings)

        report_bytes = _build_pdf_report(
            contract_name=contract_name,
            score=score,
            recommendation=recommendation,
            findings=findings,
        )
        report_b64 = base64.b64encode(report_bytes).decode("utf-8")

        return _success_response(
            {
                "contract_name": contract_name,
                "audit_score": score,
                "findings": findings,
                "recommendation": recommendation,
                "report_filename": f"{contract_name.replace(' ', '_')}_audit_report.pdf",
                "report_pdf_base64": report_b64,
                "meta": {
                    "static_findings": len(static_findings),
                    "gpt_findings": len(gpt_findings),
                    "gpt_error": gpt_error,
                },
            }
        )
    except Exception as exc:
        logger.exception("Unhandled contract audit failure")
        return _error_response(
            code="UNHANDLED_CONTRACT_AUDIT_ERROR",
            message="Unexpected contract audit failure.",
            status_code=500,
            details={"reason": str(exc)},
        )