import { useEffect, useMemo, useReducer, useState } from 'react'
import { GraphCanvas } from './components/graph/GraphCanvas'
import { graphReducer } from './domain/graph/graphReducer'
import {
  selectFlowEdges,
  selectFlowNodes,
  selectIsRunActive,
} from './domain/graph/graphSelectors'
import { emptyGraphState, type ProcessFlowNode } from './domain/graph/types'
import { layoutGraph } from './layout/elkLayout'
import { DEMO_RUN_ID, MockGraphEventSource } from './transport/MockGraphEventSource'
import './App.css'

function App() {
  const [state, dispatch] = useReducer(graphReducer, emptyGraphState)
  const [source] = useState(() => new MockGraphEventSource())
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>({})
  const [layoutError, setLayoutError] = useState<string>()

  useEffect(() => {
    const unsubscribe = source.subscribe(dispatch)
    source.connect()
    return () => {
      unsubscribe()
      source.disconnect()
    }
  }, [source])

  useEffect(() => {
    if (state.topologyVersion === 0) return
    let cancelled = false
    const nodes = selectFlowNodes(state).map((node) => ({
      ...node,
      position: positions[node.id] ?? node.position,
    }))

    void layoutGraph(nodes, selectFlowEdges(state))
      .then((laidOutNodes) => {
        if (cancelled) return
        setPositions(Object.fromEntries(
          laidOutNodes.map((node) => [node.id, { ...node.position }]),
        ))
        setLayoutError(undefined)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setLayoutError(
          error instanceof Error ? error.message : 'Unknown ELK layout failure',
        )
      })

    return () => {
      cancelled = true
    }
    // Positions are deliberately excluded: only topology changes trigger ELK.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [state.topologyVersion])

  const nodes = useMemo<ProcessFlowNode[]>(
    () => selectFlowNodes(state)
      .filter((node) => positions[node.id] !== undefined)
      .map((node) => ({ ...node, position: positions[node.id] })),
    [positions, state],
  )
  const edges = useMemo(() => selectFlowEdges(state), [state])
  const isDemoRunning = selectIsRunActive(state, DEMO_RUN_ID)

  return (
    <main className="app-shell">
      <header className="app-header">
        <div>
          <p className="eyebrow">Transport-neutral execution stream</p>
          <h1>Dynamic process graph</h1>
        </div>
        <div className="graph-summary" aria-label="Graph summary">
          <span>{Object.keys(state.nodes).length} nodes</span>
          <span>{Object.keys(state.edges).length} edges</span>
          <span>revision {state.revision}</span>
        </div>
      </header>
      {layoutError && (
        <div className="error-banner" role="alert">
          ELK could not arrange the graph: {layoutError}
        </div>
      )}
      <section className="graph-region" aria-label="Process graph">
        <GraphCanvas
          nodes={nodes}
          edges={edges}
          isDemoRunning={isDemoRunning}
          onAddNode={() => source.addNode()}
          onPlayPath={() => source.playDemoPath()}
          onReset={() => {
            setPositions({})
            source.resetDemo()
          }}
        />
      </section>
    </main>
  )
}

export default App
