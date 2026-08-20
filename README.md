# Dynamic graph proof of concept

A frontend-only vertical slice for rendering and streaming updates into a directed process graph. It demonstrates ELK top-to-bottom layout, React Flow pan/zoom, colour-coded shared-bus routing, dynamic topology updates, and a sequential `1 → 2 → 5` execution whose overlay colour belongs to the run.

## Stack

- Vite, React 19, and strict TypeScript
- `@xyflow/react` for the canvas, nodes, edges, controls, and minimap
- `elkjs` layered layout for top-to-bottom node positioning
- Vitest for pure domain tests
- Oxlint from the current Vite template

## Run locally

```bash
npm install
npm run dev
```

The toolbar can add a child beneath node 5, play the demo execution, fit the viewport, or reset the graph. Drag the empty pane to pan and use the wheel or pinch gesture to zoom.

The demo is embedded in a responsive dashboard shell with a left navigation rail and a top information header. Graph state/layout orchestration lives in `src/features/processGraph`, while `GraphCanvas` remains a reusable renderer for other pages.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Type-check and create the production bundle |
| `npm run preview` | Preview the production bundle |
| `npm run lint` | Run Oxlint |
| `npm run typecheck` | Run the TypeScript project build without emitting |
| `npm run test` | Run Vitest once for CI |
| `npm run test:watch` | Run Vitest in watch mode |

## Architecture

The application deliberately separates three kinds of state:

- **Topology** is the stable node/edge model in `src/domain/graph`. Revisioned snapshot and patch events are reduced immutably; stale or duplicate revisions are ignored.
- **Layout** is a derived set of React Flow positions in `src/layout`. ELK runs only when the accepted topology version changes, so status and animation events do not disturb the viewport.
- **Bus routing** is view metadata derived after ELK layout. Four-way fan-out is sorted by target position and assigned green, blue, yellow, and cyan endpoint pairs around a single neutral bus.
- **Execution** is run, node-status, and per-edge activity state. Each run owns its colour, allowing multiple runs to be represented independently.

`GraphEventSource` is a small transport-neutral contract with `connect`, `disconnect`, and `subscribe`. `MockGraphEventSource` uses cleaned-up timers to emit the same discriminated event union a backend adapter would emit. React components receive state and callbacks; they know nothing about SSE, WebSocket, or timer APIs.

A future `SseGraphEventSource.ts` or `WebSocketGraphEventSource.ts` belongs beside the mock in `src/transport` and should translate wire messages into validated `GraphEvent` values before notifying subscribers.

## Current limitations

- Fixed 180×80 node estimates; node measurement is not fed back to ELK.
- ELK bend points are ignored and React Flow renders smooth-step edges.
- Events are trusted after the typed adapter boundary; runtime schema validation is a future concern.
- The UI exposes one fixed demo run, though domain edge activity is keyed by run ID.
- Layout runs on the main thread and should move to a worker for very large graphs.

## Sensible next steps

Add runtime event validation, reconnect/back-pressure behaviour for the real transport, concurrent-run controls, worker-hosted layout, persistence of viewport preferences, and integration/accessibility tests for the canvas controls.

Developer references:

- [`docs/shared-bus-technical-design.md`](docs/shared-bus-technical-design.md)
- [`docs/embedding-scalability-and-streaming.md`](docs/embedding-scalability-and-streaming.md)
- [`docs/react-flow-elk-findings.md`](docs/react-flow-elk-findings.md)
