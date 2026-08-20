import { useEffect, useRef } from 'react'
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type EdgeTypes,
  type NodeTypes,
} from '@xyflow/react'
import type { AnimatedFlowEdge as FlowEdge, ProcessFlowNode } from '../../domain/graph/types'
import { AnimatedFlowEdge } from './AnimatedFlowEdge'
import { GraphToolbar } from './GraphToolbar'
import { ProcessNode } from './ProcessNode'

const nodeTypes: NodeTypes = { process: ProcessNode }
const edgeTypes: EdgeTypes = { animatedFlow: AnimatedFlowEdge }

type GraphCanvasProps = {
  nodes: ProcessFlowNode[]
  edges: FlowEdge[]
  isDemoRunning: boolean
  onAddNode: () => void
  onPlayPath: () => void
  onReset: () => void
}

function nodeColour(node: ProcessFlowNode): string {
  switch (node.data.status) {
    case 'active': return '#f97316'
    case 'completed': return '#16a34a'
    case 'failed': return '#dc2626'
    case 'idle': return '#64748b'
  }
}

function GraphCanvasInner({
  nodes,
  edges,
  isDemoRunning,
  onAddNode,
  onPlayPath,
  onReset,
}: GraphCanvasProps) {
  const { fitView } = useReactFlow()
  const didInitialFit = useRef(false)

  useEffect(() => {
    if (didInitialFit.current || nodes.length === 0) return
    const timer = window.setTimeout(() => {
      didInitialFit.current = true
      void fitView({ padding: 0.28, duration: 350 })
    }, 150)
    return () => window.clearTimeout(timer)
  }, [fitView, nodes.length])

  return (
    <div className="graph-canvas">
      <GraphToolbar
        isDemoRunning={isDemoRunning}
        onAddNode={onAddNode}
        onFitView={() => void fitView({ padding: 0.28, duration: 350 })}
        onPlayPath={onPlayPath}
        onReset={onReset}
      />
      <div className="graph-canvas__viewport">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          panOnDrag
          zoomOnScroll
          zoomOnPinch
          minZoom={0.25}
          maxZoom={2.25}
          proOptions={{ hideAttribution: true }}
        >
          <Background variant={BackgroundVariant.Dots} gap={22} size={1.3} />
          <Controls showInteractive={false} />
          <MiniMap nodeColor={nodeColour} pannable zoomable />
        </ReactFlow>
      </div>
    </div>
  )
}

export function GraphCanvas(props: GraphCanvasProps) {
  return (
    <ReactFlowProvider>
      <GraphCanvasInner {...props} />
    </ReactFlowProvider>
  )
}
