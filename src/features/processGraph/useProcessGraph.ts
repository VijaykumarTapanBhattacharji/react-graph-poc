import { useCallback, useEffect, useMemo, useReducer, useState } from 'react'
import { graphReducer } from '../../domain/graph/graphReducer'
import {
  selectFlowEdges,
  selectFlowNodes,
  selectIsRunActive,
} from '../../domain/graph/graphSelectors'
import {
  emptyGraphState,
  type BusRoute,
  type BusSourcePort,
  type ProcessFlowNode,
} from '../../domain/graph/types'
import { deriveBusRouting } from '../../layout/busRouting'
import { layoutGraph } from '../../layout/elkLayout'
import {
  DEMO_RUN_ID,
  MockGraphEventSource,
} from '../../transport/MockGraphEventSource'

export function useProcessGraph() {
  const [state, dispatch] = useReducer(graphReducer, emptyGraphState)
  const [source] = useState(() => new MockGraphEventSource())
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>({})
  const [sourcePorts, setSourcePorts] = useState<Record<string, BusSourcePort[]>>({})
  const [busRoutes, setBusRoutes] = useState<Record<string, BusRoute>>({})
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
    const edges = selectFlowEdges(state)

    void layoutGraph(nodes, edges)
      .then((laidOutNodes) => {
        if (cancelled) return
        const routing = deriveBusRouting(laidOutNodes, edges)
        setPositions(Object.fromEntries(
          laidOutNodes.map((node) => [node.id, { ...node.position }]),
        ))
        setSourcePorts(routing.sourcePortsByNodeId)
        setBusRoutes(routing.routesByEdgeId)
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
      .map((node) => ({
        ...node,
        position: positions[node.id],
        data: {
          ...node.data,
          sourcePorts: sourcePorts[node.id] ?? [],
        },
      })),
    [positions, sourcePorts, state],
  )
  const edges = useMemo(
    () => selectFlowEdges(state).map((edge) => {
      const busRoute = busRoutes[edge.id]
      return {
        ...edge,
        sourceHandle: busRoute?.sourceHandleId,
        data: {
          activities: edge.data?.activities ?? {},
          busRoute,
        },
      }
    }),
    [busRoutes, state],
  )

  const addNode = useCallback(() => source.addNode(), [source])
  const playDemoPath = useCallback(() => source.playDemoPath(), [source])
  const resetDemo = useCallback(() => {
    setPositions({})
    setSourcePorts({})
    setBusRoutes({})
    source.resetDemo()
  }, [source])

  return {
    nodes,
    edges,
    nodeCount: Object.keys(state.nodes).length,
    edgeCount: Object.keys(state.edges).length,
    revision: state.revision,
    isDemoRunning: selectIsRunActive(state, DEMO_RUN_ID),
    layoutError,
    addNode,
    playDemoPath,
    resetDemo,
  }
}
