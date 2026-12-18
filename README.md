# PrivAssist: Enterprise HR Operations, RBAC & DPDP Compliance Desk

**PrivAssist** is a production-oriented **HR Operations, RBAC Provisioning, SaaS Cost Reclamation, and DPDP Act 2023 Compliance Platform** built with **FastAPI**, **React + TypeScript + Vite + Tailwind**, **Groq LPU**, **Hybrid RAG (BM25 + ChromaDB HNSW via RRF)**, and **MCP (`mcp` 2.x)** tools.

---

## Core Capabilities

1. **Zero-Touch Onboarding & Least-Privilege RBAC:** Provisions baseline tools mapped to Role & Department via MCP, allocates IT hardware (or waitlists procurement gracefully), blocks duplicate onboarding, and routes elevated roles (`aws_prod_ro`, `payroll_db_read`) to **Fail-Closed HITL**.
2. **Just-in-Time (JIT) Access, Role Transfers & SoD Guardrails:** Enforces deterministic Segregation-of-Duties (`SOD-001` Maker-Checker), blocks prompt-injection overrides (`Sec 14.3`) and expired contractors (`Sec 11.4`), and computes entitlement diffs on department transfers (`Sec 12.3`).
3. **One-Click Offboarding & SaaS Cost Reclamation:** Revokes active SaaS seats in parallel, calculates monthly & annual INR reclaimed, triggers asset recovery, and applies Indian statutory holds (8-yr Payroll/PF/TDS under `Sec 14.2` + 2-yr suspended security logs under `Sec 7.2`).
4. **Workforce & Customer DPDP Privacy Desk:** Enforces cross-employee PII isolation (`Sec 14.4`), regex + field-level masking of PAN, Aadhaar, Bank/IFSC, CTC, phones, emails, and third-party referees (`Sec 14.1` & `2.4`), and partial erasure holds.

---

## Architecture

- **Parallel Fan-Out / Fan-In Blackboard (`src/privacy_desk.py`):** Runs `PolicyRetrievalAgent`, `Provisioning/Offboarding/PrivacyAgent`, and `ITAssetAgent` concurrently via `ThreadPoolExecutor` over a thread-safe Blackboard before `ComplianceManager` Fan-In synthesis.
- **Deterministic Guardrails & Redactor (`src/guardrails.py`, `src/redactor.py`):** Prompt-injection detection, identity gate, cross-employee isolation, RBAC/SoD validation, and regex PII scrubbing enforced in code.
- **Hybrid RAG (`src/policy_rag.py`):** Combines **ChromaDB HNSW** cosine similarity with **BM25** lexical scoring using **Reciprocal Rank Fusion (RRF)** across `data/Privacy.pdf` and `data/hr_policy_handbook.md`.
- **MCP Tool Layer (`src/mcp_tools.py`):** Real `MCPServer("PrivAssist-HR-Tools")` with Google Sheets/Drive webhook sync and automatic `LOCAL_SANDBOX_FALLBACK`.
- **FastAPI + React/TS/Vite (`api.py`, `frontend/`):** Interactive AI Ops Copilot, HITL Approval Queue, RBAC Matrix & PII-masked Directory, Hybrid RAG Explorer, and Live ROI & Audit Dashboard.

---

## Running Locally

### 1. Backend (FastAPI)
```bash
source .venv/bin/activate
pip install -r requirements.txt
uvicorn api:app --reload --port 8000
```

### 2. Frontend (React + TypeScript + Vite)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

### 3. Optional Live Google Sheets MCP Webhook
Add `GOOGLE_SHEETS_WEBHOOK_URL=<your_apps_script_web_app_url>` to `.env` to push live audit & ROI updates to Google Sheets (automatically falls back to `LOCAL_SANDBOX` if offline).

---

## Evaluation Suite (26 Scenarios)

```bash
.venv/bin/python evaluate.py
```
Verifies all **8 customer DSAR scenarios** (`REQ-001`–`REQ-008`) and **18 enterprise HR & edge-case scenarios** (`HR-001`–`HR-018`) including HITL approval resolution and `0%` unauthorized leakage.
