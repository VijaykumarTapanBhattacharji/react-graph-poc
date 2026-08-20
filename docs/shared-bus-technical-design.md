# Shared-Bus Edge Routing: Technical Design

## Status

Implemented in the graph proof of concept.

## Audience

Developers maintaining the graph domain, ELK integration, or React Flow rendering layer.

## Problem

Node `2` has four outgoing directed edges. The product design represents those connections as four colour-coded stems entering one horizontal bus and four colour-matched drops leaving that bus for the destination nodes.

The semantic topology remains four independent edges:

```text
2 -> 3
2 -> 4
2 -> 5
2 -> 7
```

The shared horizontal line is a rendering convention. It is not a domain node, hyperedge, or indication that execution state is shared.

## Visual contract

After ELK layout, direct targets are sorted by their horizontal centre coordinate. Structural colours are assigned by visual position:

| Order | Structural colour | Hex |
| --- | --- | --- |
| Leftmost | Green | `#16a34a` |
| Second | Blue | `#2563eb` |
| Third | Yellow | `#ca8a04` |
| Rightmost | Cyan | `#0891b2` |

Each logical edge renders:

- A colour-coded source handle and vertical source stem.
- A neutral shared horizontal bus.
- A destination drop using the same structural colour as the source stem.

Colour communicates which stem corresponds to which drop across the shared bus. The mapping is derived from final layout positions, not object insertion order or edge IDs.

## Architecture

```mermaid
flowchart LR
    D["Domain nodes and edges"] --> E["ELK layered layout"]
    E --> N["Positioned nodes"]
    N --> B["deriveBusRouting"]
    D --> B
    B --> P["Source ports by node ID"]
    B --> R["Bus route by edge ID"]
    P --> C["ProcessNode handles"]
    R --> A["AnimatedFlowEdge geometry"]
```

The feature deliberately remains outside the reducer. Routing is view data derived from accepted topology plus ELK positions.

## Data model

### `BusSourcePort`

Attached to `ProcessNodeViewData`, not `GraphNodeData`:

```ts
type BusSourcePort = {
  id: string
  colour: string
  colourName: string
  leftPercent: number
}
```

The port ID becomes the React Flow `sourceHandle`. `leftPercent` places four separate handles along the bottom of the source node.

### `BusRoute`

Attached to `AnimatedFlowEdgeData`, not persisted in domain edge state:

```ts
type BusRoute = {
  groupId: string
  sourceHandleId: string
  colour: string
  colourName: string
  order: number
  busY: number
  busStartX: number
  busEndX: number
  busOwner: boolean
}
```

All four routes share the same bus geometry. Exactly one route has `busOwner: true`, ensuring the neutral horizontal line is rendered once.

## Routing algorithm

`deriveBusRouting` runs after every successful topology layout:

1. Index positioned nodes by ID.
2. Group edges by source ID.
3. Select groups with exactly four outgoing edges.
4. Resolve every target node.
5. Sort the four edges by target centre `x`.
6. Assign green, blue, yellow, and cyan in order.
7. Distribute four source handles between 28% and 72% of the source width.
8. Place the bus inside the source-to-target layer gap.
9. Calculate bus extents from all stem and target-drop coordinates.
10. Return port and route records keyed by stable IDs.

The implementation currently applies the bus only to four-way fan-out. Other connections continue to use React Flow smooth-step routing.

## Rendered paths

For a bus-routed edge, the full semantic path is:

```text
source handle
  -> vertically to busY
  -> horizontally to targetX
  -> vertically to target handle
```

The resting structural layer omits the edge's individual horizontal segment. It renders only the coloured source stem and destination drop; the neutral bus supplies the common horizontal geometry.

The full semantic path is still used for execution overlays and `<animateMotion>`. Consequently, an active particle visibly travels down the correct source stem, across the bus, and down the matching destination drop.

## Structural colours and run colours

Two independent colour concepts exist:

- **Structural branch colour** is derived from left-to-right layout and identifies endpoints across the shared bus.
- **Execution-run colour** belongs to domain activity and identifies the active or completed run.

Resting stems and drops retain their structural colours. An active or settled execution overlay uses the run colour across the complete semantic path. This keeps topology identity stable while preserving the existing multi-run model.

## React lifecycle

`App` stores three derived layout records:

- Positions by node ID.
- Source ports by node ID.
- Bus routes by edge ID.

They are replaced together after ELK completes. Execution-only reducer events reuse these records, so animation and status changes do not rerun ELK or recalculate bus geometry.

The existing cancellation guard prevents an older asynchronous ELK result from replacing newer layout and routing data.

## Invariants

- Domain edge IDs and source/target relationships remain unchanged.
- Bus colour assignment is based on final target `x`, never array order.
- Four source handles are unique and match their edge `sourceHandle` values.
- All routes in a bus group share `busY`, `busStartX`, and `busEndX`.
- Exactly one edge in a group renders the bus.
- Pure execution events do not derive routing again.
- Non-bus edges preserve smooth-step behaviour.

## Accessibility

Source handles and edge groups expose colour names through accessible labels and data attributes. Colour is still the primary visible mapping in this POC. Before production, add a redundant cue such as compact branch labels or endpoint shapes for colour-vision deficiencies and monochrome output.

The existing reduced-motion rule hides the travelling particle while leaving active route highlighting visible.

## Tests

`src/layout/busRouting.test.ts` verifies:

- Colours follow laid-out target positions even when edge input order differs.
- Four unique source handles are generated.
- Exactly one route owns the bus.
- All routes share the same bus geometry.
- A single outgoing edge is not converted into a bus route.

Existing reducer and path-resolution tests continue to validate semantic topology and execution transitions.

## Known limitations

- Only exactly four outgoing edges receive shared-bus routing.
- Node dimensions remain fixed at `180 x 80`.
- Branch colours are recalculated after layout and may follow a different target if ELK reorders siblings after a topology change.
- The neutral bus has one `y` coordinate even if future targets occupy different layers.
- Colour does not yet have a visible redundant label or shape.

## Extension points

If future designs require other fan-out sizes, replace the fixed four-colour gate with an explicit routing policy. Do not silently cycle the current palette because repeated colours would make endpoint matching ambiguous.

If nodes become variable-sized, update `deriveBusRouting` to use measured width and height from React Flow rather than `PROCESS_NODE_SIZE`.

If bus routing becomes an editable domain concept rather than a visual convention, introduce an explicit topology grouping type instead of promoting the current derived view metadata into reducer state.
