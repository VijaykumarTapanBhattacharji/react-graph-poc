import ELK from 'elkjs/lib/elk.bundled.js'
import type { ElkNode } from 'elkjs/lib/elk-api.js'
import type { AnimatedFlowEdge, ProcessFlowNode } from '../domain/graph/types'

export const PROCESS_NODE_SIZE = {
  width: 180,
  height: 80,
} as const

const elk = new ELK()

export async function layoutGraph(
  nodes: ProcessFlowNode[],
  edges: AnimatedFlowEdge[],
): Promise<ProcessFlowNode[]> {
  const graph: ElkNode = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'DOWN',
      'elk.spacing.nodeNode': '48',
      'elk.layered.spacing.nodeNodeBetweenLayers': '72',
      'elk.spacing.componentComponent': '64',
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
    },
    children: nodes.map((node) => ({
      id: node.id,
      width: PROCESS_NODE_SIZE.width,
      height: PROCESS_NODE_SIZE.height,
    })),
    edges: edges.map((edge) => ({
      id: edge.id,
      sources: [edge.source],
      targets: [edge.target],
    })),
  }

  const result = await elk.layout(graph)
  const positions = new Map(
    result.children?.map((child) => [
      child.id,
      { x: child.x ?? 0, y: child.y ?? 0 },
    ]) ?? [],
  )

  return nodes.map((node) => ({
    ...node,
    position: positions.get(node.id) ?? { ...node.position },
  }))
}
