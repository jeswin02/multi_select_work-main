# RuleFlow Frontend

React 19 + TypeScript + Material UI (MUI v7) + Redux Toolkit (RTK Query) + Vite frontend for the **RuleFlow** Customer Master Data AI Business Rules platform.

## Prerequisites

- **Node.js**: `20+` (or current LTS)
- **npm**: Included with Node.js
- **Backend API**: Running locally on `http://localhost:8000` (see `../backend/README.md`)

---

## Commands to Run Locally

### 1. Open the `frontend` folder

```powershell
cd frontend
```

### 2. Install dependencies

```powershell
npm install
```

### 3. Configure `.env`

Copy `.env.example` to `.env`:

```powershell
# PowerShell
Copy-Item .env.example .env
```

```bash
# Bash / macOS / Linux
cp .env.example .env
```

Environment variables:

| Variable | Default | Description |
|---|---|---|
| `VITE_API_URL` | `http://localhost:8000` | Base URL for the FastAPI backend. Leave empty (`VITE_API_URL=`) if served behind a same-origin reverse proxy in production. |

### 4. Start the development server

```powershell
npm run dev
```

Open http://localhost:5173 in your browser.

---

## Production Build & Verification

### Type-check

```powershell
npm run typecheck
```

### Build static production bundle (`dist/`)

```powershell
npm run build
```

This runs `tsc --noEmit` followed by `vite build`, outputting split production chunks to `frontend/dist/`.

### Preview production build locally

```powershell
npm run preview
```

> **Production deployment note:** Serve `dist/` with any static web server or CDN (Nginx, Caddy, Cloudflare Pages, S3/CloudFront, etc.) with SPA fallback routing to `index.html`, and ensure the backend `CORS_ORIGINS` setting includes your frontend origin (or proxy `/api` on the same origin with `VITE_API_URL=`).

---

## Project Structure

```text
frontend/
├── .env.example
├── .gitignore
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── src/
    ├── App.tsx                         # Lazy-loaded routes wrapped in ErrorBoundary & AppLayout
    ├── main.tsx                        # React root with Redux Provider, MUI ThemeProvider & BrowserRouter
    ├── theme.ts                        # MUI theme tokens & component overrides
    ├── components/                     # Shared UI & logic components
    │   ├── AppLayout.tsx               # Sidebar navigation, top bar, user switcher & toast snackbar
    │   ├── ConfirmDialog.tsx           # Reusable confirmation modal
    │   ├── EmptyState.tsx              # Reusable empty state placeholder
    │   ├── ErrorBoundary.tsx           # Top-level render error boundary
    │   ├── MultiValuePicker.tsx        # Checkbox picker for `in` / `not_in` operators
    │   ├── RuleLogicEditor.tsx         # Recursive visual rule condition builder (ALL/ANY/NOT/leaf)
    │   └── StatusChip.tsx              # Status pill badge
    ├── constants/
    │   └── ruleflow.ts                 # Base field IDs, operator labels, default form values & demo users
    ├── features/
    │   ├── fields/
    │   │   ├── ConfiguredFieldsPanel.tsx
    │   │   ├── FieldManagementPage.tsx
    │   │   └── FieldMetadataForm.tsx
    │   ├── routing/
    │   │   ├── ApprovalPoliciesTable.tsx
    │   │   ├── ApprovalPolicyForm.tsx
    │   │   ├── ApproverRoutingPage.tsx
    │   │   └── FallbackApproversCard.tsx
    │   ├── rules/
    │   │   ├── AiRuleAssistantCard.tsx
    │   │   ├── RuleBuilderPage.tsx
    │   │   ├── RuleCatalogPanel.tsx
    │   │   └── RuleDesignerForm.tsx
    │   ├── submission/
    │   │   └── NewSubmissionPage.tsx
    │   └── submissions/
    │       ├── SubmissionDetailsDialog.tsx
    │       └── SubmissionsPage.tsx
    ├── store/
    │   ├── index.ts                    # Redux store & typed hooks
    │   ├── workspaceSlice.ts           # Active user & toast notification state
    │   └── api/
    │       └── ruleflowApi.ts          # RTK Query endpoints & cache invalidation tags
    ├── types/
    │   └── ruleflow.ts                 # TypeScript contracts matching backend Pydantic schemas
    └── utils/
        └── logicUtils.ts               # Tree helpers & RTK error message extraction
```
