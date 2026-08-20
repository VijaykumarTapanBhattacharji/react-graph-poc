# React Flow + ELK: Findings from a Dynamic Graph Proof of Concept

## Presentation brief

**Purpose:** Explain what was learned while building a dynamic, automatically laid-out process graph with React Flow and ELK.

**Audience:** Frontend engineers, architects, and technical stakeholders evaluating graph visualization options.

**Scope:** A frontend-only proof of concept that renders a directed graph, accepts topology and execution events, lays nodes out from top to bottom, and animates a run along the path `1 -> 2 -> 5`.

> **Headline finding:** React Flow and ELK work well together when their responsibilities are kept separate. React Flow should render and operate the viewport; ELK should calculate positions; application code should own topology, execution state, and transport semantics.

---

## 1. What the proof of concept demonstrates

The application proves a thin but complete vertical slice:

- A directed graph can be created and updated dynamically.
- ELK can arrange branching topology in a top-to-bottom hierarchy.
- React Flow provides a canvas-like viewport with pan, zoom, controls, and a minimap.
- Custom React Flow nodes can display process and execution state.
- Custom SVG edges can animate individual execution runs.
- Four outgoing connections can share a horizontal bus while colour-matched stems and drops preserve edge identity.
- A run can progress sequentially across multiple edges.
- Run colours can be data-driven rather than hardcoded into rendering components.
- Mock events can enter through a transport-neutral interface that a future SSE or WebSocket adapter can implement.
- Topology changes can trigger layout without relaying out the graph for every execution-status update.

The initial graph deliberately contains several branches:

```text
1
├── 2
│   ├── 3
│   ├── 4
│   └── 5
│       └── 6
└── 7
    └── 8
```

This is large enough to expose layout and routing concerns while remaining easy to explain during a live demonstration.

---

## 2. Why use React Flow and ELK together?

React Flow and ELK solve different parts of the problem.

### React Flow is the interaction and rendering layer

React Flow provides:

- Node and edge rendering.
- Viewport transforms.
- Mouse and touch panning.
- Wheel and pinch zooming.
- Controls, a background grid, and a minimap.
- Custom node and edge extension points.
- Helpers for calculating edge paths.

React Flow does **not** automatically find an aesthetically useful position for a non-trivial directed graph. It will render the positions it receives.

### ELK is the graph geometry layer

ELK provides:

- Automatic graph layout algorithms.
- Directed, layered layout suitable for process graphs.
- Control over direction and spacing.
- Coordinates for nodes after considering the complete topology.

The proof of concept uses ELK's `layered` algorithm with a `DOWN` direction. It consumes the calculated node positions, then derives shared-bus geometry for four-way fan-out. Other connections continue to use React Flow `smoothstep` paths; ELK bend points are intentionally not used.

### The integration model

```mermaid
flowchart LR
    A["Domain graph\nIDs, nodes, edges"] --> B["ELK adapter\ncalculate x/y"]
    B --> C["React Flow nodes\nwith positions"]
    A --> D["React Flow edges"]
    C --> E["React Flow viewport"]
    D --> E
    F["Execution events"] --> G["Reducer\nstatus and activities"]
    G --> E
```

> **Slide takeaway:** ELK does not replace React Flow, and React Flow does not replace ELK. Stable IDs and a small adapter connect them.

---

## 3. Architectural separation

The most important design decision was to separate four concerns:

1. **Domain state** - what nodes, edges, runs, and activities mean.
2. **Layout state** - where nodes are positioned.
3. **Rendering state** - how domain values become React Flow nodes and edges.
4. **Transport** - where graph events come from.

```mermaid
flowchart TB
    T["GraphEventSource\nMock today; SSE/WebSocket later"] -->|"GraphEvent"| R["Pure graph reducer"]
    R --> S["Domain state"]
    S -->|"topologyVersion changed"| L["ELK layout"]
    L --> P["Position map"]
    S --> V["React Flow selectors"]
    P --> V
    V --> C["GraphCanvas"]
    C --> N["ProcessNode"]
    C --> E["AnimatedFlowEdge"]
```

The source tree reflects these boundaries:

```text
src/
  components/graph/    React Flow rendering
  domain/graph/        Types, reducer, selectors
  layout/              ELK adapter
  transport/           Event-source contract and mock
  data/                Initial graph fixture
```

This separation matters because graph visualization tends to accumulate accidental coupling. Without clear boundaries, a WebSocket message can end up directly changing a React Flow node, triggering layout, resetting the viewport, and starting a CSS animation in a single callback. That approach becomes difficult to test or evolve.

---

## 4. Domain state and the event model

The reducer stores nodes, edges, and runs in records keyed by stable IDs:

```ts
type GraphState = {
  revision: number
  topologyVersion: number
  nodes: Record<string, GraphNode>
  edges: Record<string, GraphEdge>
  runs: Record<string, ExecutionRun>
}
```

Two counters have different purposes:

- `revision` represents the latest accepted topology event from the source.
- `topologyVersion` is a local signal that accepted topology has changed and layout should run again.

### Topology events

Topology events carry monotonic revision numbers and can:

- Replace the graph with a snapshot.
- Upsert nodes.
- Upsert edges.
- Remove nodes.
- Remove edges.

The reducer ignores an event when its revision is equal to or lower than the current revision. This makes duplicate delivery and out-of-order topology messages safe at the application boundary.

Removing a node also removes connected edges. This keeps the graph internally consistent and prevents React Flow from receiving edges whose endpoints no longer exist.

### Execution events

Execution events are semantic backend-style facts:

- A run started.
- An edge became active.
- An edge completed.
- A run completed.
- A run failed.

Animation is derived from an edge being in the `active` state. The domain does not infer completion from an SVG or CSS animation ending.

> **Slide takeaway:** Model events as business facts. Rendering should visualize those facts, not manufacture them.

---

## 5. How ELK layout is integrated

The layout adapter follows a simple input/output contract:

```ts
async function layoutGraph(
  nodes: ProcessFlowNode[],
  edges: AnimatedFlowEdge[],
): Promise<ProcessFlowNode[]>
```

The adapter performs four operations:

1. Converts React Flow nodes into ELK children with fixed width and height.
2. Converts directed edges into ELK source/target relationships.
3. Runs the layered algorithm asynchronously.
4. Returns new React Flow node objects with calculated positions.

Key configuration:

```ts
layoutOptions: {
  'elk.algorithm': 'layered',
  'elk.direction': 'DOWN',
  'elk.spacing.nodeNode': '48',
  'elk.layered.spacing.nodeNodeBetweenLayers': '72',
  'elk.spacing.componentComponent': '64',
}
```

### Node dimensions are part of the contract

ELK needs dimensions to avoid overlaps. The custom process node is treated as `180 x 80` pixels, and these values are centralized in `PROCESS_NODE_SIZE`.

This creates an important constraint: the rendered node must remain close to the estimated size. If nodes later grow based on arbitrary content, either their measured dimensions must be fed back into ELK or the UI must constrain their size.

### Layout is asynchronous

ELK returns a promise. The React effect uses a cancellation flag so a stale layout result does not overwrite a newer topology. This becomes important when several topology events arrive close together.

### Inputs are not mutated

The layout function returns new node objects. It preserves existing node data and updates only `position`. This aligns with React's immutable state model and makes the layout boundary easier to test or move into a Web Worker.

---

## 6. The key optimization: layout only on topology changes

Execution can generate frequent updates. If every active/completed state change caused ELK to run, the application would do unnecessary work and nodes could visibly jump while a run was progressing.

The layout effect therefore depends only on `state.topologyVersion`:

```ts
useEffect(() => {
  // Build layout input, call ELK, store positions.
}, [state.topologyVersion])
```

The following events increment `topologyVersion`:

- Snapshot replacement.
- Node upsert.
- Edge upsert.
- Node removal.
- Edge removal.

Execution events do not increment it.

This leads to a useful three-state model:

| State category | Examples | Triggers ELK? |
| --- | --- | --- |
| Topology | Node added, edge removed | Yes |
| Layout | Node `x/y` position | Result of ELK |
| Execution | Active edge, completed node | No |

> **Slide takeaway:** A graph changing colour is not the same as a graph changing shape.

---

## 7. React Flow viewport behaviour

The canvas enables:

- `panOnDrag` for free pane movement.
- `zoomOnScroll` and `zoomOnPinch`.
- A minimum zoom of `0.25` and maximum zoom of `2.25`.
- A dotted `<Background />`.
- Built-in `<Controls />`.
- A pannable and zoomable `<MiniMap />`.

The minimap uses node status to choose a colour, which provides a compact execution overview even when the main graph is zoomed out.

### Fit once, then preserve user control

The initial graph is fitted only after React Flow reports that its nodes are initialized. A ref prevents this automatic fit from repeating.

Later topology updates, such as adding a node, trigger layout but do not call `fitView()`. This preserves the user's current viewport. A toolbar button provides an explicit fit action when the user wants it.

This was a significant usability finding: automatically fitting after every update makes a live graph feel as if it is fighting the user.

---

## 8. Custom process nodes

The `ProcessNode` component displays:

- The stable numeric node ID.
- A descriptive label.
- Status: `idle`, `active`, `completed`, or `failed`.
- The count of active runs involving that node.

Target handles are at the top and source handles are at the bottom. This matches ELK's top-to-bottom layout and makes edge direction visually obvious.

The component is memoized. It receives only its own node data and does not subscribe to a global store. This limits rerenders and keeps the node reusable.

Custom node registration is also kept outside the React component:

```ts
const nodeTypes = { process: ProcessNode }
```

React Flow compares these configuration objects. Recreating them during every render can cause warnings and unnecessary work.

---

## 9. Animated custom edges

The edge component combines React Flow path calculation with standard SVG animation.

### Path generation

`getSmoothStepPath()` calculates the SVG path from the source and target coordinates supplied by React Flow.

### Rendering layers

Each edge can render up to three visual layers:

1. A permanent muted base edge.
2. A coloured overlay representing active, completed, or failed activity.
3. A coloured SVG circle moving along the path while activity is active.

The moving particle uses:

```tsx
<circle r="5" fill={activity.colour}>
  <animateMotion
    dur="1.1s"
    repeatCount="indefinite"
    path={edgePath}
  />
</circle>
```

### Colour belongs to the run

Activities are keyed by `runId`, and each activity carries the run colour. The edge component does not choose a business colour itself.

```ts
type EdgeActivity = {
  runId: string
  colour: string
  status: 'active' | 'completed' | 'failed'
}
```

This supports multiple run identities on the same graph. The current toolbar exposes one demo run, but the edge data model is not limited to one.

### Accessibility

Under `prefers-reduced-motion: reduce`, the moving particle is hidden while the coloured active overlay remains visible. State is still communicated without continuous motion.

---

## 10. Sequential execution of `1 -> 2 -> 5`

The requested node path is first resolved into concrete edge IDs:

```text
["1", "2", "5"] -> ["1-2", "2-5"]
```

Resolution is based on source and target IDs rather than assuming an edge naming convention. If no directed edge connects two adjacent nodes, the selector throws a clear error.

The mock event sequence is:

```mermaid
sequenceDiagram
    participant M as Mock event source
    participant R as Reducer
    participant U as React Flow UI
    M->>R: run-started
    M->>R: edge 1-2 activated
    R->>U: animate 1-2
    M->>R: edge 1-2 completed
    R->>U: settle 1-2
    M->>R: edge 2-5 activated
    R->>U: animate 2-5
    M->>R: edge 2-5 completed
    M->>R: run completed at node 5
    R->>U: destination completed
```

The mock uses timers only to schedule events. It does not directly update React components. The reducer remains the single interpreter of execution semantics.

The play action returns early when the demo is already running, and the toolbar button is disabled based on reducer state.

---

## 11. Transport-neutral event delivery

The UI does not depend on WebSocket, SSE, or timer APIs. It depends on this interface:

```ts
interface GraphEventSource {
  connect(): void
  disconnect(): void
  subscribe(listener: GraphEventListener): () => void
}
```

`MockGraphEventSource` implements the interface with a listener set and scheduled timers. A future adapter can implement the same contract and translate wire messages into the `GraphEvent` union.

### React Strict Mode considerations

Development Strict Mode can mount, clean up, and remount effects. The mock therefore:

- Makes `connect()` idempotent.
- Makes unsubscription idempotent.
- Tracks every active timer.
- Cancels timers during `disconnect()` and reset.
- Checks connection state before emitting.

This prevents duplicate subscriptions and orphaned timers during development.

### Recommended production boundary

A real transport adapter should additionally:

- Validate incoming payloads at runtime.
- Handle reconnects and resumption revisions.
- Define ordering and back-pressure behaviour.
- Surface transport health separately from graph execution state.
- Avoid exposing raw browser transport events to the reducer.

---

## 12. Dynamic topology updates

The **Add node** action demonstrates the complete topology pipeline:

1. The mock creates a new node with a stable ID.
2. It emits a revisioned node-upsert event.
3. It emits a revisioned edge-upsert event connecting the new node to node 5.
4. The reducer accepts the newer revisions and increments `topologyVersion`.
5. The ELK effect recalculates all node positions.
6. React Flow rerenders the graph at the new positions.
7. The existing viewport is preserved.

This is representative of how a backend-driven topology update would flow through the system.

---

## 13. Testing strategy

Most tests target the pure domain layer rather than mocking React Flow internals.

Current tests cover:

- Applying a snapshot.
- Upserting a node and an edge without duplicates.
- Ignoring duplicate and stale revisions.
- Removing a node and its connected edges.
- Resolving `1 -> 2 -> 5` into `1-2 -> 2-5`.
- Progressing execution from the first edge to the second.
- Reporting a missing connection clearly.

This test distribution reflects another finding: most correctness risks are in topology and execution transitions, not in whether React Flow can render an SVG path.

Useful future tests would cover:

- Concurrent runs with different colours.
- Run failure while an edge is active.
- Mock-source timer cleanup under remount.
- Layout cancellation when topology changes rapidly.
- Browser-level viewport and reduced-motion behaviour.

---

## 14. What worked well

### React Flow

- Fast setup for a usable interactive canvas.
- Strong custom node and edge extension points.
- Built-in controls and minimap reduce implementation effort.
- Typed `Node` and `Edge` aliases integrate cleanly with TypeScript.
- Path helpers allow SVG animation without replacing the rendering engine.

### ELK

- The layered algorithm produces sensible process-flow geometry.
- Direction and spacing are configurable with a small adapter.
- Layout is independent enough to move to a worker later.
- Branching is handled substantially better than hand-authored positions.

### Combined approach

- Each library stays focused on what it does well.
- Stable IDs make mapping straightforward.
- Domain tests do not need a browser or graph renderer.
- The transport can change without rewriting graph components.

---

## 15. Shared-bus branch routing convention

The implemented design includes an unusual routing pattern for a node with four outgoing connections. Instead of drawing four complete resting edge paths independently, the connections visually join a long horizontal **shared bus** and then split into four destination drops.

```text
                         source node
                    ┌─────────────────┐
                    │        2        │
                    └─────────────────┘
                      │   │   │   │
                     green blue yellow cyan
                      │   │   │   │
              ────────┴───┴───┴───┴──────── shared bus
                │             │      │             │
              green          blue  yellow         cyan
                │             │      │             │
             ┌─────┐       ┌─────┐ ┌─────┐      ┌─────┐
             │  A  │       │  B  │ │  C  │      │  D  │
             └─────┘       └─────┘ └─────┘      └─────┘
             leftmost        second   third       rightmost
```

### How a viewer resolves each connection

The mapping is explicit:

| Source stem | Destination position | Destination drop |
| --- | --- | --- |
| Green | Leftmost box | Green |
| Blue | Second box from the left | Blue |
| Yellow | Third box from the left | Yellow |
| Cyan | Rightmost box | Cyan |

The viewer should **not** have to infer that the first source line connects to the first destination merely because both are first from the left. The matching colour at both ends carries the connection identity across the visually shared horizontal segment.

### Structural colour versus execution colour

This introduces two separate colour systems that should not be conflated:

- **Branch colour** identifies which source stem and destination drop belong to the same structural connection: green, blue, yellow, or cyan.
- **Run colour** identifies a live or historical execution run and is used by the animated edge overlay.

Branch colour is layout metadata. Run colour is domain execution data. If a branch becomes active, the UI needs a deliberate combination rule—for example, retain the branch colour on the endpoint stems while using the run colour for the moving particle and active glow.

### Relationship to ELK ordering

ELK may determine the final horizontal order of child nodes. The branch-colour assignment must therefore be produced after layout if the requirement is strictly positional:

1. Group outgoing edges by source node.
2. Read the laid-out `x` coordinate of each target.
3. Sort targets from left to right.
4. Assign green, blue, yellow, and cyan in that order.
5. Pass the resulting branch colour and shared-bus geometry to the rendering layer.

The application must not treat object insertion order or an edge ID such as `2-5` as a substitute for the laid-out target order.

### React Flow implementation implication

A normal React Flow edge renders one complete source-to-target path and does not automatically know the geometry of its sibling edges. A true shared bus therefore needs a small group-routing layer after ELK layout.

The implementation derives a bus-group view model containing:

- Source node ID.
- Ordered outgoing edge IDs.
- One bus `y` coordinate.
- Left and right bus extents.
- A distinct source-stem `x` coordinate for each connection.
- Each target's destination-drop `x` coordinate.
- The structural colour assigned to each connection.

The renderer draws the neutral horizontal bus once, then draws the coloured stems and drops for each logical edge. Domain topology remains unchanged: every connection is still an ordinary directed edge even though the visual representation shares a segment. Active and completed execution overlays continue to use the full logical path across the bus.

### Accessibility recommendation

Colour can remain the primary visual convention, but it should not be the only cue. A production design should add one redundant identifier per branch, such as a short label, endpoint marker shape, or accessible edge description. This protects the mapping for colour-vision deficiencies, monochrome screenshots, and low-contrast projectors.

> **Slide takeaway:** The bus is shared geometry, not a shared semantic edge. Matching endpoint colours preserve the identity of four independent directed connections.

---

## 16. Limitations and tradeoffs

### Fixed node dimensions

The current layout assumes every node is `180 x 80`. Variable content or resizable nodes would require measurement and another layout pass.

### Main-thread layout

ELK currently runs in the UI thread. This is acceptable for the small proof of concept but may cause pauses on large graphs. The isolated async adapter is intentionally shaped so it can move into a Web Worker.

### Full relayout on topology changes

Any accepted topology update recalculates the graph. Incremental or mental-map-preserving layout is not implemented.

### Edge routing is split between libraries

ELK positions nodes, React Flow routes ordinary smooth-step edges, and a derived view model routes the four-way shared bus. Crowded graphs may eventually benefit from ELK bend points or more advanced routing.

### Bundle size

The production build reports a large-chunk warning because the application bundles React Flow and ELK. Lazy-loading the graph view, splitting the ELK adapter, or moving layout into a worker are possible next steps.

### Runtime validation

TypeScript protects code at compile time, but a real backend can still send invalid JSON. Production transport adapters need runtime schema validation.

---

## 17. Recommended next steps

### Near term

1. Add a real SSE or WebSocket adapter behind `GraphEventSource`.
2. Validate wire messages before dispatching domain events.
3. Add transport connection and retry status to the UI.
4. Add explicit controls for multiple concurrent runs.
5. Expand tests for failure and concurrency.
6. Add redundant branch labels or endpoint shapes so bus identity does not depend on colour alone.

### Scale and performance

1. Move ELK into a Web Worker.
2. Measure real node dimensions when content becomes variable.
3. Debounce or batch bursts of topology events.
4. Explore partial layout or position pinning to preserve the user's mental map.
5. Profile large graphs before introducing rendering optimizations.

### Product readiness

1. Define backend revision and replay semantics.
2. Add graph loading, empty, disconnected, and invalid-event states.
3. Add keyboard navigation and deeper accessibility testing.
4. Decide whether completed-run history should remain visible or fade.
5. Add telemetry for layout duration, event lag, and dropped/invalid messages.

---

## 18. Suggested presentation flow

### 12-15 minute version

1. **Problem and goal - 1 minute**  
   Show why dynamic directed graphs need both interaction and automatic layout.

2. **Library responsibilities - 2 minutes**  
   Explain that React Flow renders and ELK positions.

3. **Architecture - 3 minutes**  
   Walk through events, reducer, topology version, ELK, and React Flow selectors.

4. **Live demo - 3 minutes**  
   Pan and zoom, add a node, fit the graph, and play `1 -> 2 -> 5`.

5. **Important implementation findings - 3 minutes**  
   Cover topology-only relayout, the shared-bus colour convention, run-owned colour, fit-once behaviour, and Strict Mode cleanup.

6. **Tradeoffs and recommendation - 2 minutes**  
   Discuss fixed sizes, worker layout, bundle size, and production transport validation.

### Demo script

1. Start with the graph fitted in the viewport.
2. Drag the pane and zoom to establish React Flow's interaction model.
3. Click **Add node** and point out that ELK rearranges the topology without automatically resetting the viewport.
4. Click **Fit graph** to show explicit viewport control.
5. Click **Play 1 -> 2 -> 5** and narrate each semantic event as the active particle moves.
6. Point out that completed edges retain the run colour.
7. Click **Reset demo** and explain that this is a newer revisioned snapshot, not a component reset.

The shared bus should be presented during the live graph demo. Emphasize that it is derived rendering metadata: the domain still contains four independent edges, and run-colour animation travels along the complete logical route.

---

## 19. Final assessment

React Flow and ELK are a strong combination for an interactive, directed process graph:

- React Flow removes most of the work involved in canvas interaction and extensible rendering.
- ELK removes the need to hand-place branching directed topology.
- The combination remains maintainable when a domain reducer owns graph meaning and a narrow adapter owns layout conversion.

The main engineering challenge is not calling ELK or drawing an edge. It is deciding **when** layout should run, **which** state belongs to the domain, and **how** external events enter the system without coupling transport code to rendering code.

For this proof of concept, the recommended direction is to keep the current separation, add a validated real transport adapter, and move ELK to a worker only when graph size or profiling justifies it.
