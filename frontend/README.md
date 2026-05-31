# Disposable Design Canvas Prototype

Minimal React Flow prototype for visualizing the product shape before the full
frontend exists.

This intentionally uses `@xyflow/react`, the current package name for React
Flow. It seeds a small system-design graph with modules, responsibilities,
interface status, and labeled contracts between modules.

This is not the production frontend. It exists to help the backend/product shape
become visible before the durable `design-web` repo lands.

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

This is a prototype inside the backend repo for speed. The durable frontend can
move to `design-web` once the canvas contract settles.
