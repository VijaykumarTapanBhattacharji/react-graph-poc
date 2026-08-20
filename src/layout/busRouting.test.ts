import { describe, expect, it } from 'vitest'
import type { AnimatedFlowEdge, ProcessFlowNode } from '../domain/graph/types'
import { BUS_BRANCH_COLOURS, deriveBusRouting } from './busRouting'

function node(id: string, x: number, y: number): ProcessFlowNode {
  return {
    id,
    type: 'process',
    position: { x, y },
    data: {
      label: `Node ${id}`,
      status: 'idle',
      activeRunIds: [],
      sourcePorts: [],
    },
  }
}

function edge(source: string, target: string): AnimatedFlowEdge {
  return {
    id: `${source}-${target}`,
    type: 'animatedFlow',
    source,
    target,
    data: { activities: {} },
  }
}

describe('deriveBusRouting', () => {
  it('assigns the four branch colours by laid-out target position', () => {
    const nodes = [
      node('2', 300, 0),
      node('3', 500, 180),
      node('4', 20, 180),
      node('5', 260, 180),
      node('7', 740, 180),
    ]
    const edges = [edge('2', '3'), edge('2', '4'), edge('2', '5'), edge('2', '7')]

    const routing = deriveBusRouting(nodes, edges)

    expect([
      routing.routesByEdgeId['2-4'].colourName,
      routing.routesByEdgeId['2-5'].colourName,
      routing.routesByEdgeId['2-3'].colourName,
      routing.routesByEdgeId['2-7'].colourName,
    ]).toEqual(BUS_BRANCH_COLOURS.map((colour) => colour.name))
    expect(routing.sourcePortsByNodeId['2']).toHaveLength(4)
    expect(routing.routesByEdgeId['2-4'].busOwner).toBe(true)
    expect(Object.values(routing.routesByEdgeId).filter((route) => route.busOwner))
      .toHaveLength(1)
  })

  it('uses shared bus geometry while keeping unique source handles', () => {
    const nodes = [
      node('2', 300, 0),
      node('3', 20, 180),
      node('4', 260, 180),
      node('5', 500, 180),
      node('7', 740, 180),
      node('8', 740, 360),
    ]
    const edges = [
      edge('2', '3'), edge('2', '4'), edge('2', '5'), edge('2', '7'), edge('7', '8'),
    ]

    const routing = deriveBusRouting(nodes, edges)
    const routes = ['2-3', '2-4', '2-5', '2-7']
      .map((edgeId) => routing.routesByEdgeId[edgeId])

    expect(new Set(routes.map((route) => route.busY)).size).toBe(1)
    expect(new Set(routes.map((route) => route.busStartX)).size).toBe(1)
    expect(new Set(routes.map((route) => route.busEndX)).size).toBe(1)
    expect(new Set(routes.map((route) => route.sourceHandleId)).size).toBe(4)
    expect(routing.routesByEdgeId['7-8']).toBeUndefined()
  })
})
