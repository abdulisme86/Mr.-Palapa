# PALAPA Intelligence API (v1.0.0-mvp)

## Overview & Architecture

- **PALAPA** is the Industrial Intelligence Engine powering engineering reasoning, hybrid RAG over uploaded technical documentation, SATRIA multidisciplinary engineering knowledge, Knowledge Graph context, and deterministic engineering calculators.
- **Mr. Palapa** is the single conversational AI Agent serving both the standalone PALAPA application (`/api/assistant/chat`) and the **VALNUSA** enterprise integration API (`/api/palapa/chat`).
- **Data Ownership**: VALNUSA remains the authoritative owner of enterprise organizations, plants, assets, work orders, and operational telemetry. Any `authorized_context` passed by a trusted VALNUSA backend is processed **ephemerally in memory for the current request only** and is **never** written into PALAPA's public knowledge base (`documents`, `documentChunks`, or shared Knowledge Graph).

---

## Authentication & Security Model

All Gemini LLM and embedding calls execute strictly on the server using `process.env.GEMINI_API_KEY`. API keys are never exposed to frontend code.

`POST /api/palapa/chat` enforces strict trust boundaries:

1. **Trusted VALNUSA Backend (`X-Palapa-Service-Key`)**
   - Header: `X-Palapa-Service-Key: <PALAPA_SERVICE_API_KEY>`
   - Verified in constant time against `process.env.PALAPA_SERVICE_API_KEY`.
   - Grants trusted backend status (`isTrustedBackend = true`), allowing enterprise `organization_id`, `user_id`, `user_role`, `plant_id`, `asset_id`, and `authorized_context`.
2. **Signed VALNUSA Bearer JWT (`Authorization: Bearer <token>`)**
   - Verified with HMAC-SHA256 (`HS256`) against `process.env.VALNUSA_AUTH_SECRET` (`exp` required).
   - Token claims (`user_id`/`sub`, `organization_id`/`org_id`, `user_role`/`role`) are authoritative. Any mismatch between request body claims and token claims is rejected (`403 Forbidden`).
   - `authorized_context` is accepted only when paired with `X-Palapa-Service-Key` or a service-scoped token (`actor_type: "service"` or `trusted_backend: true`).
3. **Unverified Browser / Standalone Requests**
   - Unauthenticated requests **cannot** claim an enterprise `organization_id`, `plant_id`, or supply `authorized_context` (`401 Unauthorized`).
   - Any unverified `user_role` or `user_id` supplied in the request body is ignored and sandboxed to `organization_id = "standalone"`, `user_id = "usr-standalone-guest"`, and `user_role = "Standalone Engineer"`.
4. **Multi-Tenant Conversation Isolation**
   - Conversations are strictly scoped by `(organization_id, user_id, conversation_id)`. Attempting to access or continue a `conversation_id` owned by another organization or user returns `403 Forbidden`.
   - Enterprise VALNUSA conversations are excluded from standalone UI endpoints (`GET /api/conversations`, `GET /api/dashboard`).

---

## Endpoints

### 1. Health Check — `GET /api/palapa/health`

Returns service health, active capabilities, and whether enterprise auth mechanisms are configured (boolean flags only; never exposes secrets).

**Example Response (`200 OK`)**

```json
{
  "status": "ok",
  "service": "PALAPA Intelligence Engine",
  "agent": "Mr. Palapa",
  "vendor": "VALNUSA",
  "version": "1.0.0-mvp",
  "aiConfigured": true,
  "capabilities": {
    "chat": true,
    "rag": true,
    "satriaKnowledge": true,
    "knowledgeGraph": true,
    "engineeringCalculators": 6,
    "trustedEnterpriseAuth": {
      "serviceApiKeyConfigured": true,
      "signedJwtConfigured": true
    }
  },
  "timestamp": "2026-11-30T16:50:00.000Z"
}
```

---

### 2. Intelligence Chat — `POST /api/palapa/chat`

Orchestrates Mr. Palapa reasoning:
1. Validates request structure and enforces authentication/authorization boundaries.
2. Classifies user intent and adapts tone/depth to the verified `user_role` (e.g., Field Operator vs Reliability Engineer vs Plant Manager).
3. Retrieves relevant engineering chunks from the public PALAPA Knowledge Base (hybrid `gemini-embedding-2` + BM25), SATRIA domain & standards catalog, and Knowledge Graph.
4. Executes deterministic engineering tools when appropriate (`run_engineering_calculator`, `search_engineering_knowledge`, `query_asset_knowledge_graph`, `inspect_authorized_enterprise_context`).
5. Synthesizes a grounded response with verified `sources`, `insights`, `recommended_actions`, `assumptions`, and `limitations`.

#### Request Body Schema

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `message` | `string` | Yes | Engineering question or prompt (1–8000 chars). |
| `user_id` | `string` | Enterprise: Yes | User identifier (verified from JWT or trusted backend). |
| `organization_id` | `string` | Enterprise: Yes | Tenant organization ID (`"standalone"` for public sandbox). |
| `user_role` | `string` | Enterprise: Yes | Role used for explanation adaptation (e.g., `"Reliability Engineer"`, `"Operator"`, `"Plant Manager"`). |
| `context_type` | `string` | No (default `"general"`) | One of: `general`, `troubleshooting`, `maintenance`, `asset_health`, `reliability`, `process_engineering`, `calculation`, `document_qa`, `safety_review`. |
| `plant_id` | `string` | No | Optional VALNUSA plant identifier (requires verified enterprise auth). |
| `asset_id` | `string` | No | Optional asset tag/ID (e.g., `"P-101A"`). |
| `conversation_id` | `string` | No | Scoped conversation ID (`[a-zA-Z0-9_-]{4,128}`). Auto-generated if omitted. |
| `authorized_context` | `object` | No | Optional ephemeral operational/asset payload (<= 64 KB) supplied strictly by a trusted backend. |

#### Response Body Schema (`200 OK`)

| Field | Type | Description |
| :--- | :--- | :--- |
| `answer` | `string` | Mr. Palapa's main response, grounded and tailored to `user_role`. |
| `summary` | `string` | Concise 1–3 sentence summary. |
| `sources` | `array` | Verified citations (`knowledge_base`, `satria_reference`, `knowledge_graph`, `authorized_context`, `engineering_calculation`). |
| `insights` | `string[]` | Key technical observations and diagnostic hypotheses. |
| `recommended_actions` | `string[]` | Prioritized, safety-conscious checks or engineering actions. |
| `assumptions` | `string[]` | Explicit operating, scope, or calculation assumptions. |
| `limitations` | `string[]` | Missing data, unverified hypotheses, or human-validation requirements. |
| `conversation_id` | `string` | Tenant-scoped conversation identifier for follow-up turns. |

---

## Example Requests & Responses

### Example A: Trusted VALNUSA Backend Call (Troubleshooting + Calculation + `authorized_context`)

```bash
curl -X POST http://localhost:3000/api/palapa/chat \
  -H "Content-Type: application/json" \
  -H "X-Palapa-Service-Key: $PALAPA_SERVICE_API_KEY" \
  -d '{
    "message": "Pump P-101A is showing elevated vibration and suction noise at 85 m3/h and 48 m head (water density 998 kg/m3, pump efficiency 74%, motor efficiency 94%). Estimate required shaft/electrical power and assess likely causes.",
    "user_id": "usr-valnusa-442",
    "organization_id": "org-valnusa-refinery-east",
    "user_role": "Reliability Engineer",
    "context_type": "troubleshooting",
    "plant_id": "plant-bontang-01",
    "asset_id": "P-101A",
    "authorized_context": {
      "asset": {
        "tag": "P-101A",
        "service": "Cooling Water Booster",
        "ratedFlowM3h": 90,
        "ratedHeadM": 50,
        "motorNameplateKw": 22
      },
      "recentTelemetry": {
        "suctionPressureBarG": 0.18,
        "bearingTempC": 78.4,
        "overallVibrationMmS": 6.8
      }
    }
  }'
```

**Example `200 OK` Response**

```json
{
  "answer": "Hello! Based on the operating point you shared for Cooling Water Booster Pump P-101A (85 m3/h at 48 m head), I calculated an estimated hydraulic power of 11.09 kW, brake shaft power of 14.99 kW, and electrical input power of 15.95 kW—which remains within the 22 kW motor nameplate rating provided in your VALNUSA asset context. However, the combination of suction noise, low suction pressure (0.18 bar g), and elevated overall vibration (6.8 mm/s) strongly points toward incipient cavitation or partial suction strainer blockage rather than pure electrical overload.",
  "summary": "Pump P-101A power demand (~15.0 kW shaft / ~16.0 kW electrical) is within its 22 kW nameplate rating, while low suction pressure (0.18 bar g) and 6.8 mm/s vibration indicate likely cavitation or suction restriction hypotheses requiring field verification.",
  "sources": [
    {
      "source_type": "engineering_calculation",
      "title": "Centrifugal Pump Hydraulic, Shaft & Electrical Power",
      "reference_id": "pump_hydraulic_power",
      "excerpt": "Hydraulic Power (Ph): 11.091 kW | Brake Shaft Power (Pb): 14.988 kW | Electrical Input Power: 15.945 kW",
      "relevance": "Deterministic engineering calculation executed via PALAPA/SATRIA tool."
    },
    {
      "source_type": "authorized_context",
      "title": "VALNUSA Enterprise Context (org-valnusa-refinery-east · P-101A)",
      "reference_id": "P-101A",
      "relevance": "Ephemeral authorized enterprise operational context supplied by trusted VALNUSA backend."
    },
    {
      "source_type": "satria_reference",
      "title": "API 610 / ISO 13709",
      "reference_id": "satria:API 610 / ISO 13709",
      "relevance": "Matched SATRIA engineering standards catalog."
    }
  ],
  "insights": [
    "Calculated brake shaft power (14.99 kW) leaves roughly 32% margin below the 22 kW motor rating, assuming 74% pump efficiency.",
    "0.18 bar g suction pressure is close to vapor/NPSH risk limits depending on cooling water temperature and suction line losses.",
    "6.8 mm/s broadband vibration with suction noise is characteristic of cavitation or flow recirculation, though bearing wear or coupling misalignment cannot be excluded without spectral data."
  ],
  "recommended_actions": [
    "Check suction strainer differential pressure and verify suction isolation valve is 100% open.",
    "Compute site NPSHa using actual cooling water temperature, suction vessel level, and suction piping friction loss, and compare against OEM NPSHr curve.",
    "Capture FFT vibration spectrum (1X, 2X, vane-pass, and high-frequency cavitation noise) and inspect bearing housing temperature trend.",
    "Follow site LOTO and permit-to-work procedures before any physical inspection or strainer cleaning."
  ],
  "assumptions": [
    "Fluid treated as water at 998 kg/m3 with constant 74% pump hydraulic efficiency and 94% motor efficiency.",
    "Vibration reading (6.8 mm/s) assumed to be broadband RMS velocity on the bearing housing."
  ],
  "limitations": [
    "No OEM pump curve (NPSHr vs flow) or cooling water temperature was available in the public knowledge base or authorized context.",
    "Root cause remains an unconfirmed hypothesis pending spectral vibration and NPSHa verification by a qualified site engineer."
  ],
  "conversation_id": "palapa-7a91c3e2b104"
}
```

### Example B: Standalone Sandbox Call (No Enterprise Auth)

```bash
curl -X POST http://localhost:3000/api/palapa/chat \
  -H "Content-Type: application/json" \
  -d '{
    "message": "What are the key diagnostic checks for high discharge temperature on a rotary screw air compressor?",
    "context_type": "maintenance"
  }'
```

### Example C: Rejected Spoofed Enterprise Request (`401 Unauthorized`)

If an unauthenticated browser request tries to impersonate an enterprise `organization_id` or inject `authorized_context`:

```json
{
  "error": "Enterprise organization_id and plant_id access require verified VALNUSA authentication.",
  "code": "ENTERPRISE_AUTH_REQUIRED"
}
```
