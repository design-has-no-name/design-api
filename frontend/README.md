# Design Web

Product canvas for creating, reviewing, and forking structured system designs.

This intentionally uses `@xyflow/react`, the current package name for React
Flow. It seeds live saved designs with modules, responsibilities, interface
tabs, contract fields, notes, and review affordances.

## Run it

From the repo root, prefer Docker Compose:

```bash
make up
```

For frontend-only work:

```bash
cd frontend
npm ci
npm run dev
```

Then open the URL printed by Vite, usually `http://localhost:5173`.

## Build check

```bash
npm run build
```

The frontend currently lives in this repository so the API contract and canvas
surface can evolve together. If it later moves to its own repo, this directory
remains the source of the product behavior to preserve.
