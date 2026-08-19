import { describe, expect, it } from 'vitest'
import { cloneInitialGraph } from '../../data/initialGraph'
import { graphReducer } from './graphReducer'
import { resolveNodePath } from './graphSelectors'
import {
  emptyGraphState,
  type ExecutionRun,
  type GraphEdge,
  type GraphNode,
  type GraphState,
} from './types'

function snapshotState(revision = 1): GraphState {
  return graphReducer(emptyGraphState, {
    type: 'topology/snapshot-replaced',
    revision,
    snapshot: cloneInitialGraph(),
  })
}

describe('graphReducer topology events', () => {
  it('applies a graph snapshot', () => {
    const state = snapshotState(4)

    expect(state.revision).toBe(4)
    expect(Object.keys(state.nodes)).toHaveLength(8)
    expect(Object.keys(state.edges)).toHaveLength(7)
    expect(state.nodes['1'].data.label).toBe('Receive request')
  })

  it('upserts a node and edge without creating duplicates', () => {
    const original = snapshotState()
    const updatedNode: GraphNode = {
      ...original.nodes['2'],
      data: { ...original.nodes['2'].data, label: 'Updated router' },
    }
    const updatedEdge: GraphEdge = {
      ...original.edges['1-2'],
      data: { activities: {} },
    }
    const withNode = graphReducer(original, {
      type: 'topology/nodes-upserted',
      revision: 2,
      nodes: [updatedNode],
    })
    const withEdge = graphReducer(withNode, {
      type: 'topology/edges-upserted',
      revision: 3,
      edges: [updatedEdge],
    })

    expect(Object.keys(withEdge.nodes)).toHaveLength(8)
    expect(Object.keys(withEdge.edges)).toHaveLength(7)
    expect(withEdge.nodes['2'].data.label).toBe('Updated router')
  })

  it('ignores duplicate and stale topology revisions', () => {
    const state = snapshotState(5)
    const node: GraphNode = {
      id: '99',
      data: { label: 'Should be ignored', status: 'idle', activeRunIds: [] },
    }

    expect(graphReducer(state, {
      type: 'topology/nodes-upserted',
      revision: 5,
      nodes: [node],
    })).toBe(state)
    expect(graphReducer(state, {
      type: 'topology/nodes-upserted',
      revision: 3,
      nodes: [node],
    })).toBe(state)
  })

  it('removes a node and its connected edges', () => {
    const state = graphReducer(snapshotState(), {
      type: 'topology/nodes-removed',
      revision: 2,
      nodeIds: ['2'],
    })

    expect(state.nodes['2']).toBeUndefined()
    expect(Object.values(state.edges).some(
      (edge) => edge.source === '2' || edge.target === '2',
    )).toBe(false)
  })
})

describe('graph path and execution behaviour', () => {
  it('resolves node path 1 → 2 → 5 into edge IDs', () => {
    const state = snapshotState()
    expect(resolveNodePath(state.nodes, state.edges, ['1', '2', '5']))
      .toEqual(['1-2', '2-5'])
  })

  it('progresses execution from the first edge to the second', () => {
    const run: ExecutionRun = {
      id: 'run-a',
      colour: '#7c3aed',
      status: 'running',
      nodePath: ['1', '2', '5'],
      edgePath: ['1-2', '2-5'],
      completedEdgeIds: [],
    }
    let state = graphReducer(snapshotState(), { type: 'execution/run-started', run })
    state = graphReducer(state, {
      type: 'execution/edge-activated', runId: run.id, edgeId: '1-2',
    })
    expect(state.runs[run.id].activeEdgeId).toBe('1-2')

    state = graphReducer(state, {
      type: 'execution/edge-completed', runId: run.id, edgeId: '1-2',
    })
    state = graphReducer(state, {
      type: 'execution/edge-activated', runId: run.id, edgeId: '2-5',
    })

    expect(state.runs[run.id].activeEdgeId).toBe('2-5')
    expect(state.runs[run.id].completedEdgeIds).toEqual(['1-2'])
    expect(state.edges['1-2'].data.activities[run.id].status).toBe('completed')
    expect(state.edges['2-5'].data.activities[run.id]).toEqual({
      runId: run.id,
      colour: run.colour,
      status: 'active',
    })
    expect(state.nodes['1'].data.status).toBe('completed')
    expect(state.nodes['2'].data.status).toBe('active')
  })

  it('fails clearly when a requested path has no connecting edge', () => {
    const state = snapshotState()

    expect(() => resolveNodePath(state.nodes, state.edges, ['1', '6']))
      .toThrow('no directed edge connects "1" to "6"')
  })
})
