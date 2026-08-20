import type { Edge, Node } from '@xyflow/react'

export const NODE_STATUSES = ['idle', 'active', 'completed', 'failed'] as const
export type NodeStatus = (typeof NODE_STATUSES)[number]

export const ACTIVITY_STATUSES = ['active', 'completed', 'failed'] as const
export type EdgeActivityStatus = (typeof ACTIVITY_STATUSES)[number]

export const RUN_STATUSES = ['running', 'completed', 'failed'] as const
export type ExecutionRunStatus = (typeof RUN_STATUSES)[number]

export type EdgeActivity = {
  runId: string
  colour: string
  status: EdgeActivityStatus
}

export type GraphNodeData = {
  label: string
  status: NodeStatus
  activeRunIds: string[]
}

export type GraphEdgeData = {
  activities: Record<string, EdgeActivity>
}

export type BusSourcePort = {
  id: string
  colour: string
  colourName: string
  leftPercent: number
}

export type BusRoute = {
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

export type ProcessNodeViewData = GraphNodeData & {
  sourcePorts: BusSourcePort[]
}

export type AnimatedFlowEdgeData = GraphEdgeData & {
  busRoute?: BusRoute
}

export type GraphNode = {
  id: string
  data: GraphNodeData
}

export type GraphEdge = {
  id: string
  source: string
  target: string
  data: GraphEdgeData
}

export type ExecutionRun = {
  id: string
  colour: string
  status: ExecutionRunStatus
  nodePath: string[]
  edgePath: string[]
  activeEdgeId?: string
  completedEdgeIds: string[]
  error?: string
}

export type GraphSnapshot = {
  nodes: GraphNode[]
  edges: GraphEdge[]
}

export type GraphPatch = {
  upsertNodes?: GraphNode[]
  upsertEdges?: GraphEdge[]
  removeNodeIds?: string[]
  removeEdgeIds?: string[]
}

type RevisionedEvent = {
  revision: number
}

export type GraphSnapshotEvent = RevisionedEvent & {
  type: 'topology/snapshot-replaced'
  snapshot: GraphSnapshot
}

export type GraphNodesUpsertedEvent = RevisionedEvent & {
  type: 'topology/nodes-upserted'
  nodes: GraphNode[]
}

export type GraphEdgesUpsertedEvent = RevisionedEvent & {
  type: 'topology/edges-upserted'
  edges: GraphEdge[]
}

export type GraphNodesRemovedEvent = RevisionedEvent & {
  type: 'topology/nodes-removed'
  nodeIds: string[]
}

export type GraphEdgesRemovedEvent = RevisionedEvent & {
  type: 'topology/edges-removed'
  edgeIds: string[]
}

export type ExecutionRunStartedEvent = {
  type: 'execution/run-started'
  run: ExecutionRun
}

export type ExecutionEdgeActivatedEvent = {
  type: 'execution/edge-activated'
  runId: string
  edgeId: string
}

export type ExecutionEdgeCompletedEvent = {
  type: 'execution/edge-completed'
  runId: string
  edgeId: string
}

export type ExecutionRunCompletedEvent = {
  type: 'execution/run-completed'
  runId: string
  destinationNodeId: string
}

export type ExecutionRunFailedEvent = {
  type: 'execution/run-failed'
  runId: string
  message: string
  nodeId?: string
}

export type TopologyEvent =
  | GraphSnapshotEvent
  | GraphNodesUpsertedEvent
  | GraphEdgesUpsertedEvent
  | GraphNodesRemovedEvent
  | GraphEdgesRemovedEvent

export type ExecutionEvent =
  | ExecutionRunStartedEvent
  | ExecutionEdgeActivatedEvent
  | ExecutionEdgeCompletedEvent
  | ExecutionRunCompletedEvent
  | ExecutionRunFailedEvent

export type GraphEvent = TopologyEvent | ExecutionEvent

export type GraphState = {
  revision: number
  topologyVersion: number
  nodes: Record<string, GraphNode>
  edges: Record<string, GraphEdge>
  runs: Record<string, ExecutionRun>
}

export type ProcessFlowNode = Node<ProcessNodeViewData, 'process'>
export type AnimatedFlowEdge = Edge<AnimatedFlowEdgeData, 'animatedFlow'>

export const emptyGraphState: GraphState = {
  revision: 0,
  topologyVersion: 0,
  nodes: {},
  edges: {},
  runs: {},
}
