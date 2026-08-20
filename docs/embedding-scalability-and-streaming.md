# Graph Embedding, Scalability, and Streaming Notes

## Status and audience

This document records the architectural and performance findings from the graph proof of concept. It is intended for developers integrating the graph into the main dashboard or replacing the mock source with a backend event stream.

## Decision summary

- `GraphCanvas` is a reusable renderer and can be mounted in any page with a correctly sized parent.
- `useProcessGraph` owns the feature lifecycle: reducer, event source, ELK layout, shared-bus derivation, and demo actions.
- `DashboardShell` owns application chrome: sidebar, top information header, and the main content cell.
- The initial production guardrail should be **250 simultaneously visible nodes**, pending measurement with representative data.
- ELK should move to a Web Worker before targeting large or frequently changing graphs.
- Topology events from SSE or WebSocket should be validated and batched before triggering layout.
- The current shared bus is dynamic for exactly four outgoing branches; a fifth branch intentionally falls back to normal edge routing.

## Component boundaries

The dashboard POC uses this composition:

```text
App
├── useProcessGraph
│   ├── GraphEventSource
│   ├── graphReducer
│   ├── ELK layout
│   └── shared-bus derivation
└── DashboardShell
    ├── DashboardSidebar
    ├── DashboardHeader
    └── Main content
        └── GraphCanvas
            ├── GraphToolbar
            ├── ProcessNode
            └── AnimatedFlowEdge
```

### `GraphCanvas`

`src/components/graph/GraphCanvas.tsx` is the React Flow renderer. Its inputs are positioned nodes, routed edges, execution status, and action callbacks. It does not subscribe to SSE, WebSocket, or the mock event source.

The component owns a local `ReactFlowProvider`. This is appropriate while all viewport controls are inside the canvas. If a dashboard header button must call `fitView()` or another React Flow hook, move the provider above both the external controls and `GraphCanvas`, or expose a narrow controller/ref API.

### `useProcessGraph`

`src/features/processGraph/useProcessGraph.ts` is the container boundary. It:

- Connects and disconnects the event source.
- Dispatches the typed event union into the reducer.
- Invokes ELK only when `topologyVersion` changes.
- Stores derived positions, source ports, and bus routes.
- Recombines current execution state with stable layout metadata.
- Exposes memoized toolbar actions.

Because this logic is not inside `GraphCanvas`, the same canvas can be rendered in another page with a different source, toolbar, or application shell.

### `DashboardShell`

`src/components/dashboard/DashboardShell.tsx` implements the reference layout:

- Persistent navigation in the left column.
- Page and topology information in the top row of the content column.
- Graph canvas filling the remaining content area.

No router or dashboard framework was introduced. Navigation items are visual POC placeholders.

## Required sizing contract

React Flow measures its parent element. Every ancestor between the page shell and `<ReactFlow>` must provide usable width and height.

The dashboard uses a bounded grid:

```css
.dashboard-shell {
  display: grid;
  grid-template:
    "sidebar header" 104px
    "sidebar content" minmax(0, 1fr)
    / 220px minmax(0, 1fr);
  height: 100%;
}

.dashboard-content {
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.graph-region {
  width: 100%;
  height: 100%;
}
```

The `minmax(0, 1fr)`, `min-width: 0`, and `min-height: 0` declarations are important. Without them, large canvas content can force grid tracks to grow and create unintended document scrolling.

Reference: [React Flow common errors - parent width and height](https://reactflow.dev/learn/troubleshooting/common-errors).

## Scalability is multi-dimensional

There is no meaningful universal maximum node count. The practical limit depends on:

- Number of visible nodes.
- Number and density of edges.
- Graph depth and crossing complexity.
- Frequency of topology changes.
- Frequency of execution events.
- Complexity of custom node markup and CSS.
- Number of animated edges.
- Whether the minimap and shadows are enabled.
- Main-thread time spent in layout.
- Run history retained in memory.

React Flow's performance guidance recommends memoized components and callbacks, avoiding broad subscriptions to node arrays, collapsing large trees, and simplifying styles and animations when graphs grow.

Reference: [React Flow performance guidance](https://reactflow.dev/learn/advanced-use/performance).

## Local ELK benchmark

### Environment

- Date: 2026-08-19
- Node.js: 26.4.0
- `elkjs`: 0.12.0
- Algorithm: layered, top to bottom
- Node dimensions: 180 x 80
- Results: single local runs after a small warm-up

These measurements include ELK layout only. They exclude React reconciliation, DOM/SVG rendering, minimap work, styling, and animation.

### Tree-shaped graph

Each node except the root had one incoming edge, producing approximately one edge per node.

| Nodes | Edges | ELK layout time |
| ---: | ---: | ---: |
| 100 | 99 | 47 ms |
| 250 | 249 | 65 ms |
| 500 | 499 | 104 ms |
| 1,000 | 999 | 172 ms |
| 2,000 | 1,999 | 311 ms |

### Denser layered DAG

Each node connected to as many as three nodes in the next generated layer.

| Nodes | Edges | ELK layout time |
| ---: | ---: | ---: |
| 100 | 267 | 83 ms |
| 250 | 702 | 197 ms |
| 500 | 1,431 | 357 ms |
| 1,000 | 2,904 | 778 ms |

### Interpretation

Edge density and graph shape matter as much as node count. A 1,000-node tree completed layout much faster than a 1,000-node denser DAG. Because ELK currently runs on the browser's main thread, a 300-800 ms layout would be a visible UI pause even if React rendering were free.

ELK Layered performs multiple phases, including layer assignment, crossing minimization, node placement, and routing-related work. More edges and crossings increase the work.

Reference: [ELK Layered algorithm](https://eclipse.dev/elk/reference/algorithms/org-eclipse-elk-layered.html).

## Practical operating ranges

These are engineering guardrails, not library guarantees:

| Visible graph size | Current POC assessment |
| --- | --- |
| Up to about 200 nodes | Expected to be comfortable for ordinary event rates. |
| 200-500 nodes | Likely workable, but profile real node content, edge density, and update frequency. |
| 500-1,000 nodes | Requires a worker, event batching, reduced visual effects, and collapsed/hidden regions. |
| More than 1,000 visible nodes | Not a safe target for the current implementation. Use progressive disclosure or virtualization-like techniques. |
| Several thousand total nodes | Possible only when most nodes are not rendered simultaneously. |

The recommended initial product guardrail is **250 visible nodes**. Build representative 500-node and 1,000-node fixtures before raising it.

## Current bottlenecks

### Full layout for every accepted topology change

`topologyVersion` correctly prevents status-only relayouts, but every accepted topology event still starts a complete ELK layout. The cancellation flag prevents an older result from being committed; it does not cancel ELK computation that is already running.

Backend bursts should therefore be coalesced into one patch or buffered briefly before layout.

### Main-thread ELK

The isolated async layout adapter is ready to be moved behind a Web Worker. This should happen before large topology updates are allowed in production.

### Rebuilding React Flow arrays

The feature currently regenerates the complete React Flow node and edge arrays after reducer updates. Components are memoized, and callback references are stable, but high-frequency execution events will still create array and view-object churn.

At scale, preserve object identity for unchanged nodes/edges or introduce narrower memoized selectors keyed by the changed IDs.

### DOM and SVG rendering

Custom nodes are DOM elements and edges are SVG paths. Large visible graphs increase browser layout, paint, hit-testing, and memory work independently of ELK.

### Animation and visual effects

Each active edge can contain an SVG `<animateMotion>` particle plus an overlay. Many concurrent active runs will be more expensive than a static graph. Shadows and minimap rendering add additional cost.

For a high-activity view, cap animated particles, disable continuous animation when zoomed far out, and retain a simpler active highlight.

### Unbounded execution history

Runs remain in `state.runs`, and edge activities remain keyed by run ID. A long-running event stream will grow memory unless completed runs are expired, summarized, or moved to separate history storage.

### Fixed node dimensions

ELK and bus routing assume nodes are 180 x 80. Variable-height labels require measured React Flow dimensions followed by layout. React Flow 12 exposes measured dimensions on `node.measured`.

Reference: [React Flow 12 dimension handling](https://reactflow.dev/learn/troubleshooting/migrate-to-v12).

## Shared-bus growth behaviour

The bus geometry is derived after ELK. It is not a static bitmap or fixed-width line.

For the existing four children, every topology layout:

1. Reads each target's final horizontal centre.
2. Sorts the targets from left to right.
3. Assigns green, blue, yellow, and cyan.
4. Recalculates the bus width from the outermost stem/drop coordinates.
5. Recalculates the bus vertical position inside the layer gap.
6. Reconnects edge `sourceHandle` IDs to the four coloured ports.

### Behaviour by update

| Incoming change | Current result |
| --- | --- |
| Node label or execution status changes | No ELK or bus recalculation. |
| A child elsewhere is added | Graph relayouts; the four-way bus remains. |
| One of the four bus children is replaced | Bus recalculates for the new four targets. |
| The four children reorder horizontally | Colours are reassigned by the new left-to-right order. |
| A fifth outgoing edge is added to node 2 | The four-way policy no longer matches; those edges fall back to ordinary routing. |
| An outgoing edge is removed, leaving three | The bus is not rendered because the design policy requires four. |

The exact-four gate is intentional. Repeating colours for extra branches would make matching ambiguous.

### Options for more than four children

Choose a product rule before generalizing:

1. Enforce a maximum of four branches per bus.
2. Split large fan-out into multiple labelled bus rows.
3. Collapse additional branches behind an expandable summary node.
4. Introduce a larger accessible palette plus visible branch labels.

If colour must represent stable business identity rather than current screen position, the backend should provide a `branchSlot` or stable branch key. Otherwise a topology relayout can legitimately move a child and change its positional colour.

See [Shared-Bus Edge Routing: Technical Design](./shared-bus-technical-design.md) for implementation details.

## Backend event-stream readiness

The `GraphEventSource` interface is transport-neutral, so an SSE or WebSocket implementation can replace the mock without modifying rendering components.

### Supported event flow

```mermaid
sequenceDiagram
    participant B as Backend
    participant A as SSE/WebSocket adapter
    participant R as Reducer
    participant L as ELK + bus routing
    participant V as React Flow view
    B->>A: revisioned topology message
    A->>A: parse and validate
    A->>R: GraphEvent
    R->>L: topologyVersion changed
    L->>V: positions and routes
    B->>A: execution event
    A->>R: GraphEvent
    R->>V: status/activity update only
```

### Work required for a real adapter

- Runtime validation of external JSON.
- Reconnect and resubscribe behaviour.
- Snapshot/resume semantics using topology revisions.
- Per-run ordering or sequence numbers for execution events.
- Duplicate handling across reconnects.
- Connection-health state separate from graph execution state.
- Back-pressure or batching for topology bursts.
- A retention policy for completed runs and activities.

### Recommended batching policy

Do not emit hundreds of individual node and edge upserts directly into layout. Prefer one of:

- Backend-generated graph patches containing all related changes.
- A short client-side collection window followed by one reducer action.
- Explicit transaction boundaries in the event protocol.

Execution events should continue to update immediately because they do not trigger layout.

## Recommended optimization sequence

1. Establish 250/500/1,000-node fixtures using representative topology and labels.
2. Record ELK duration, React commit duration, event-to-paint latency, and memory.
3. Move ELK and bus derivation into a Web Worker.
4. Batch topology events before layout.
5. Preserve node/edge view-object identity for unchanged records.
6. Add collapse/expand and default-hidden branches.
7. Reduce minimap and animation detail above a defined threshold.
8. Add completed-run retention and pruning.
9. Add an explicit large-graph warning or enforced visible-node cap.

## Acceptance criteria before production

- Dashboard embedding works at supported desktop and compact widths.
- Parent sizing never produces document-level scrolling.
- Representative 250-node graphs stay responsive during execution updates.
- Topology layout does not block the UI beyond the agreed latency budget.
- Reconnect does not duplicate topology or execution state.
- Run history has a bounded retention policy.
- A fifth bus branch follows a defined product rule rather than silently becoming ambiguous.
- Colour-coded branches have a redundant accessible identifier.
