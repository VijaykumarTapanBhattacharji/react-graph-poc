import type {
  EdgeActivity,
  GraphEdge,
  GraphEvent,
  GraphNode,
  GraphState,
} from './types'

function indexById<T extends { id: string }>(items: T[]): Record<string, T> {
  return Object.fromEntries(items.map((item) => [item.id, item]))
}

function isStaleTopologyEvent(state: GraphState, revision: number): boolean {
  return revision <= state.revision
}

function upsertById<T extends { id: string }>(
  existing: Record<string, T>,
  items: T[],
): Record<string, T> {
  const next = { ...existing }
  for (const item of items) {
    next[item.id] = item
  }
  return next
}

function withoutKeys<T>(existing: Record<string, T>, ids: string[]): Record<string, T> {
  const removed = new Set(ids)
  return Object.fromEntries(
    Object.entries(existing).filter(([id]) => !removed.has(id)),
  )
}

function updateNode(
  nodes: Record<string, GraphNode>,
  nodeId: string,
  update: (node: GraphNode) => GraphNode,
): Record<string, GraphNode> {
  const node = nodes[nodeId]
  return node ? { ...nodes, [nodeId]: update(node) } : nodes
}

function updateEdgeActivity(
  edges: Record<string, GraphEdge>,
  edgeId: string,
  activity: EdgeActivity,
): Record<string, GraphEdge> {
  const edge = edges[edgeId]
  if (!edge) return edges

  return {
    ...edges,
    [edgeId]: {
      ...edge,
      data: {
        ...edge.data,
        activities: { ...edge.data.activities, [activity.runId]: activity },
      },
    },
  }
}

function removeRunActivity(
  edges: Record<string, GraphEdge>,
  runId: string,
): Record<string, GraphEdge> {
  return Object.fromEntries(
    Object.entries(edges).map(([edgeId, edge]) => {
      const { [runId]: _removed, ...activities } = edge.data.activities
      return [edgeId, { ...edge, data: { ...edge.data, activities } }]
    }),
  )
}

function removeActiveRun(node: GraphNode, runId: string): GraphNode {
  return {
    ...node,
    data: {
      ...node.data,
      activeRunIds: node.data.activeRunIds.filter((id) => id !== runId),
    },
  }
}

export function graphReducer(state: GraphState, event: GraphEvent): GraphState {
  switch (event.type) {
    case 'topology/snapshot-replaced':
      if (isStaleTopologyEvent(state, event.revision)) return state
      return {
        revision: event.revision,
        topologyVersion: state.topologyVersion + 1,
        nodes: indexById(event.snapshot.nodes),
        edges: indexById(event.snapshot.edges),
        runs: {},
      }

    case 'topology/nodes-upserted':
      if (isStaleTopologyEvent(state, event.revision)) return state
      return {
        ...state,
        revision: event.revision,
        topologyVersion: state.topologyVersion + 1,
        nodes: upsertById(state.nodes, event.nodes),
      }

    case 'topology/edges-upserted':
      if (isStaleTopologyEvent(state, event.revision)) return state
      return {
        ...state,
        revision: event.revision,
        topologyVersion: state.topologyVersion + 1,
        edges: upsertById(state.edges, event.edges),
      }

    case 'topology/nodes-removed': {
      if (isStaleTopologyEvent(state, event.revision)) return state
      const removedIds = new Set(event.nodeIds)
      const edges = Object.fromEntries(
        Object.entries(state.edges).filter(
          ([, edge]) => !removedIds.has(edge.source) && !removedIds.has(edge.target),
        ),
      )
      return {
        ...state,
        revision: event.revision,
        topologyVersion: state.topologyVersion + 1,
        nodes: withoutKeys(state.nodes, event.nodeIds),
        edges,
      }
    }

    case 'topology/edges-removed':
      if (isStaleTopologyEvent(state, event.revision)) return state
      return {
        ...state,
        revision: event.revision,
        topologyVersion: state.topologyVersion + 1,
        edges: withoutKeys(state.edges, event.edgeIds),
      }

    case 'execution/run-started': {
      const resetNodes = Object.fromEntries(
        Object.entries(state.nodes).map(([nodeId, node]) => {
          const cleaned = removeActiveRun(node, event.run.id)
          return [
            nodeId,
            event.run.nodePath.includes(nodeId)
              ? {
                  ...cleaned,
                  data: {
                    ...cleaned.data,
                    status: cleaned.data.activeRunIds.length > 0 ? 'active' as const : 'idle' as const,
                  },
                }
              : cleaned,
          ]
        }),
      )
      return {
        ...state,
        nodes: resetNodes,
        edges: removeRunActivity(state.edges, event.run.id),
        runs: { ...state.runs, [event.run.id]: event.run },
      }
    }

    case 'execution/edge-activated': {
      const run = state.runs[event.runId]
      const edge = state.edges[event.edgeId]
      if (!run || run.status !== 'running' || !edge) return state
      const activate = (node: GraphNode): GraphNode => ({
        ...node,
        data: {
          ...node.data,
          status: 'active',
          activeRunIds: node.data.activeRunIds.includes(run.id)
            ? node.data.activeRunIds
            : [...node.data.activeRunIds, run.id],
        },
      })
      let nodes = updateNode(state.nodes, edge.source, activate)
      nodes = updateNode(nodes, edge.target, activate)
      return {
        ...state,
        nodes,
        edges: updateEdgeActivity(state.edges, edge.id, {
          runId: run.id,
          colour: run.colour,
          status: 'active',
        }),
        runs: {
          ...state.runs,
          [run.id]: { ...run, activeEdgeId: edge.id },
        },
      }
    }

    case 'execution/edge-completed': {
      const run = state.runs[event.runId]
      const edge = state.edges[event.edgeId]
      if (!run || run.status !== 'running' || !edge) return state
      const complete = (node: GraphNode): GraphNode => ({
        ...node,
        data: {
          ...node.data,
          activeRunIds: node.data.activeRunIds.filter((id) => id !== run.id),
          status: node.data.activeRunIds.some((id) => id !== run.id)
            ? 'active'
            : 'completed',
        },
      })
      return {
        ...state,
        nodes: updateNode(state.nodes, edge.source, complete),
        edges: updateEdgeActivity(state.edges, edge.id, {
          runId: run.id,
          colour: run.colour,
          status: 'completed',
        }),
        runs: {
          ...state.runs,
          [run.id]: {
            ...run,
            activeEdgeId: undefined,
            completedEdgeIds: run.completedEdgeIds.includes(edge.id)
              ? run.completedEdgeIds
              : [...run.completedEdgeIds, edge.id],
          },
        },
      }
    }

    case 'execution/run-completed': {
      const run = state.runs[event.runId]
      if (!run) return state
      const nodes = Object.fromEntries(
        Object.entries(state.nodes).map(([nodeId, node]) => {
          const cleaned = removeActiveRun(node, run.id)
          return [
            nodeId,
            nodeId === event.destinationNodeId
              ? {
                  ...cleaned,
                  data: {
                    ...cleaned.data,
                    status: cleaned.data.activeRunIds.length > 0
                      ? 'active' as const
                      : 'completed' as const,
                  },
                }
              : cleaned,
          ]
        }),
      )
      return {
        ...state,
        nodes,
        runs: {
          ...state.runs,
          [run.id]: { ...run, status: 'completed', activeEdgeId: undefined },
        },
      }
    }

    case 'execution/run-failed': {
      const run = state.runs[event.runId]
      if (!run) return state
      const failedEdgeId = run.activeEdgeId
      let edges = state.edges
      if (failedEdgeId) {
        edges = updateEdgeActivity(edges, failedEdgeId, {
          runId: run.id,
          colour: run.colour,
          status: 'failed',
        })
      }
      let nodes = Object.fromEntries(
        Object.entries(state.nodes).map(([nodeId, node]) => [
          nodeId,
          removeActiveRun(node, run.id),
        ]),
      )
      if (event.nodeId) {
        nodes = updateNode(nodes, event.nodeId, (node) => ({
          ...node,
          data: { ...node.data, status: 'failed' },
        }))
      }
      return {
        ...state,
        nodes,
        edges,
        runs: {
          ...state.runs,
          [run.id]: {
            ...run,
            status: 'failed',
            error: event.message,
            activeEdgeId: undefined,
          },
        },
      }
    }
  }
}
