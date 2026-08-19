import type { GraphEvent } from '../domain/graph/types'

export type GraphEventListener = (event: GraphEvent) => void

export interface GraphEventSource {
  connect(): void
  disconnect(): void
  subscribe(listener: GraphEventListener): () => void
}
