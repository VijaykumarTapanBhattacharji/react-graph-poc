import { cloneInitialGraph } from '../data/initialGraph'
import { resolveNodePath } from '../domain/graph/graphSelectors'
import type {
  ExecutionRun,
  GraphEdge,
  GraphEvent,
  GraphNode,
  GraphSnapshot,
} from '../domain/graph/types'
import type { GraphEventListener, GraphEventSource } from './GraphEventSource'

export const DEMO_RUN_ID = 'demo-run'
export const DEMO_RUN_COLOUR = '#f97316'

export class MockGraphEventSource implements GraphEventSource {
  private listeners = new Set<GraphEventListener>()
  private timers = new Set<ReturnType<typeof setTimeout>>()
  private connected = false
  private demoRunning = false
  private revision = 1
  private graph = cloneInitialGraph()
  private nextNodeNumber = 9

  connect(): void {
    if (this.connected) return
    this.connected = true
    this.schedule(() => {
      this.emit({
        type: 'topology/snapshot-replaced',
        revision: this.revision,
        snapshot: this.cloneGraph(),
      })
    }, 0)
  }

  disconnect(): void {
    if (!this.connected) return
    this.connected = false
    this.demoRunning = false
    for (const timer of this.timers) clearTimeout(timer)
    this.timers.clear()
  }

  subscribe(listener: GraphEventListener): () => void {
    this.listeners.add(listener)
    let subscribed = true
    return () => {
      if (!subscribed) return
      subscribed = false
      this.listeners.delete(listener)
    }
  }

  addNode(): void {
    const id = String(this.nextNodeNumber++)
    const parentId = '5'
    const node: GraphNode = {
      id,
      data: { label: `Dynamic task ${id}`, status: 'idle', activeRunIds: [] },
    }
    const edge: GraphEdge = {
      id: `${parentId}-${id}`,
      source: parentId,
      target: id,
      data: { activities: {} },
    }

    this.graph = {
      nodes: [...this.graph.nodes, node],
      edges: [...this.graph.edges, edge],
    }
    this.emit({
      type: 'topology/nodes-upserted',
      revision: ++this.revision,
      nodes: [node],
    })
    this.emit({
      type: 'topology/edges-upserted',
      revision: ++this.revision,
      edges: [edge],
    })
  }

  playDemoPath(): boolean {
    if (this.demoRunning || !this.connected) return false

    const nodePath = ['1', '2', '5']
    const edgePath = resolveNodePath(
      Object.fromEntries(this.graph.nodes.map((node) => [node.id, node])),
      Object.fromEntries(this.graph.edges.map((edge) => [edge.id, edge])),
      nodePath,
    )
    const run: ExecutionRun = {
      id: DEMO_RUN_ID,
      colour: DEMO_RUN_COLOUR,
      status: 'running',
      nodePath,
      edgePath,
      completedEdgeIds: [],
    }

    this.demoRunning = true
    this.emit({ type: 'execution/run-started', run })
    this.schedule(
      () => this.emit({ type: 'execution/edge-activated', runId: run.id, edgeId: edgePath[0] }),
      120,
    )
    this.schedule(
      () => this.emit({ type: 'execution/edge-completed', runId: run.id, edgeId: edgePath[0] }),
      1_050,
    )
    this.schedule(
      () => this.emit({ type: 'execution/edge-activated', runId: run.id, edgeId: edgePath[1] }),
      1_220,
    )
    this.schedule(
      () => this.emit({ type: 'execution/edge-completed', runId: run.id, edgeId: edgePath[1] }),
      2_150,
    )
    this.schedule(() => {
      this.emit({
        type: 'execution/run-completed',
        runId: run.id,
        destinationNodeId: nodePath.at(-1) ?? '5',
      })
      this.demoRunning = false
    }, 2_260)
    return true
  }

  resetDemo(): void {
    for (const timer of this.timers) clearTimeout(timer)
    this.timers.clear()
    this.demoRunning = false
    this.graph = cloneInitialGraph()
    this.nextNodeNumber = 9
    this.emit({
      type: 'topology/snapshot-replaced',
      revision: ++this.revision,
      snapshot: this.cloneGraph(),
    })
  }

  private cloneGraph(): GraphSnapshot {
    return {
      nodes: this.graph.nodes.map((node) => ({
        ...node,
        data: { ...node.data, activeRunIds: [...node.data.activeRunIds] },
      })),
      edges: this.graph.edges.map((edge) => ({
        ...edge,
        data: { ...edge.data, activities: { ...edge.data.activities } },
      })),
    }
  }

  private emit(event: GraphEvent): void {
    if (!this.connected) return
    for (const listener of this.listeners) listener(event)
  }

  private schedule(callback: () => void, delay: number): void {
    const timer = setTimeout(() => {
      this.timers.delete(timer)
      if (this.connected) callback()
    }, delay)
    this.timers.add(timer)
  }
}
