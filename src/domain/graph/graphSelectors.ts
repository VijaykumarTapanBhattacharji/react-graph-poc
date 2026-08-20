import type {
  AnimatedFlowEdge,
  GraphEdge,
  GraphState,
  ProcessFlowNode,
} from './types'

export function resolveNodePath(
  nodes: Record<string, { id: string }>,
  edges: Record<string, GraphEdge>,
  nodePath: string[],
): string[] {
  if (nodePath.length < 2) {
    return []
  }

  for (const nodeId of nodePath) {
    if (!nodes[nodeId]) {
      throw new Error(`Cannot resolve path: node "${nodeId}" does not exist.`)
    }
  }

  return nodePath.slice(0, -1).map((source, index) => {
    const target = nodePath[index + 1]
    const edge = Object.values(edges).find(
      (candidate) => candidate.source === source && candidate.target === target,
    )

    if (!edge) {
      throw new Error(
        `Cannot resolve path: no directed edge connects "${source}" to "${target}".`,
      )
    }

    return edge.id
  })
}

export function selectFlowNodes(state: GraphState): ProcessFlowNode[] {
  return Object.values(state.nodes).map((node) => ({
    id: node.id,
    type: 'process',
    data: { ...node.data, sourcePorts: [] },
    position: { x: 0, y: 0 },
  }))
}

export function selectFlowEdges(state: GraphState): AnimatedFlowEdge[] {
  return Object.values(state.edges).map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    type: 'animatedFlow',
    data: { ...edge.data },
  }))
}

export function selectIsRunActive(state: GraphState, runId: string): boolean {
  return state.runs[runId]?.status === 'running'
}
