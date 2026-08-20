import type { GraphEdge, GraphNode, GraphSnapshot } from '../domain/graph/types'

function node(id: string, label: string): GraphNode {
  return {
    id,
    data: { label, status: 'idle', activeRunIds: [] },
  }
}

function edge(source: string, target: string): GraphEdge {
  return {
    id: `${source}-${target}`,
    source,
    target,
    data: { activities: {} },
  }
}

export const initialGraph: GraphSnapshot = {
  nodes: [
    node('1', 'Receive request'),
    node('2', 'Route work'),
    node('3', 'Validate input'),
    node('4', 'Audit request'),
    node('5', 'Process order'),
    node('6', 'Send receipt'),
    node('7', 'Record metrics'),
    node('8', 'Archive trace'),
  ],
  edges: [
    edge('1', '2'),
    edge('2', '3'),
    edge('2', '4'),
    edge('2', '5'),
    edge('2', '7'),
    edge('5', '6'),
    edge('7', '8'),
  ],
}

export function cloneInitialGraph(): GraphSnapshot {
  return {
    nodes: initialGraph.nodes.map((item) => ({
      ...item,
      data: { ...item.data, activeRunIds: [] },
    })),
    edges: initialGraph.edges.map((item) => ({
      ...item,
      data: { ...item.data, activities: {} },
    })),
  }
}
