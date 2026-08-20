import type {
  AnimatedFlowEdge,
  BusRoute,
  BusSourcePort,
  ProcessFlowNode,
} from '../domain/graph/types'
import { PROCESS_NODE_SIZE } from './elkLayout'

export const BUS_BRANCH_COLOURS = [
  { name: 'green', value: '#16a34a' },
  { name: 'blue', value: '#2563eb' },
  { name: 'yellow', value: '#ca8a04' },
  { name: 'cyan', value: '#0891b2' },
] as const

export type BusRouting = {
  sourcePortsByNodeId: Record<string, BusSourcePort[]>
  routesByEdgeId: Record<string, BusRoute>
}

const HANDLE_START_PERCENT = 28
const HANDLE_END_PERCENT = 72
const BUS_POSITION_RATIO = 0.38
const MINIMUM_STEM_LENGTH = 28

function nodeCentreX(node: ProcessFlowNode): number {
  return node.position.x + PROCESS_NODE_SIZE.width / 2
}

export function deriveBusRouting(
  nodes: ProcessFlowNode[],
  edges: AnimatedFlowEdge[],
): BusRouting {
  const nodesById = new Map(nodes.map((node) => [node.id, node]))
  const edgesBySource = new Map<string, AnimatedFlowEdge[]>()

  for (const edge of edges) {
    const outgoing = edgesBySource.get(edge.source) ?? []
    outgoing.push(edge)
    edgesBySource.set(edge.source, outgoing)
  }

  const sourcePortsByNodeId: Record<string, BusSourcePort[]> = {}
  const routesByEdgeId: Record<string, BusRoute> = {}

  for (const [sourceId, outgoing] of edgesBySource) {
    if (outgoing.length !== BUS_BRANCH_COLOURS.length) continue

    const sourceNode = nodesById.get(sourceId)
    const ordered = outgoing
      .map((edge) => ({ edge, target: nodesById.get(edge.target) }))
      .filter(
        (item): item is { edge: AnimatedFlowEdge; target: ProcessFlowNode } =>
          item.target !== undefined,
      )
      .sort((left, right) => nodeCentreX(left.target) - nodeCentreX(right.target))

    if (!sourceNode || ordered.length !== BUS_BRANCH_COLOURS.length) continue

    const sourceBottom = sourceNode.position.y + PROCESS_NODE_SIZE.height
    const nearestTargetTop = Math.min(...ordered.map(({ target }) => target.position.y))
    const verticalGap = nearestTargetTop - sourceBottom
    const busY = sourceBottom + Math.max(
      MINIMUM_STEM_LENGTH,
      verticalGap * BUS_POSITION_RATIO,
    )
    const handleStep = (
      HANDLE_END_PERCENT - HANDLE_START_PERCENT
    ) / (ordered.length - 1)
    const sourceStemXs = ordered.map((_, index) => (
      sourceNode.position.x
      + PROCESS_NODE_SIZE.width
      * (HANDLE_START_PERCENT + handleStep * index)
      / 100
    ))
    const targetDropXs = ordered.map(({ target }) => nodeCentreX(target))
    const busStartX = Math.min(...sourceStemXs, ...targetDropXs)
    const busEndX = Math.max(...sourceStemXs, ...targetDropXs)
    const groupId = `bus-${sourceId}`

    sourcePortsByNodeId[sourceId] = ordered.map(({ edge }, index) => {
      const branchColour = BUS_BRANCH_COLOURS[index]
      const sourceHandleId = `${groupId}-${edge.id}`
      const leftPercent = HANDLE_START_PERCENT + handleStep * index

      routesByEdgeId[edge.id] = {
        groupId,
        sourceHandleId,
        colour: branchColour.value,
        colourName: branchColour.name,
        order: index,
        busY,
        busStartX,
        busEndX,
        busOwner: index === 0,
      }

      return {
        id: sourceHandleId,
        colour: branchColour.value,
        colourName: branchColour.name,
        leftPercent,
      }
    })
  }

  return { sourcePortsByNodeId, routesByEdgeId }
}
