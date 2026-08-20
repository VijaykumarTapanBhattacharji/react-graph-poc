import { memo } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'
import type { ProcessFlowNode } from '../../domain/graph/types'

function ProcessNodeComponent({ data, id }: NodeProps<ProcessFlowNode>) {
  return (
    <article className={`process-node process-node--${data.status}`}>
      <Handle type="target" position={Position.Top} />
      <div className="process-node__header">
        <span className="process-node__id">{id}</span>
        <span className="process-node__status">{data.status}</span>
      </div>
      <strong className="process-node__label">{data.label}</strong>
      {data.activeRunIds.length > 0 && (
        <div className="process-node__run" title={data.activeRunIds.join(', ')}>
          <span aria-hidden="true" />
          {data.activeRunIds.length} active run{data.activeRunIds.length === 1 ? '' : 's'}
        </div>
      )}
      {data.sourcePorts.length > 0 ? data.sourcePorts.map((port) => (
        <Handle
          key={port.id}
          id={port.id}
          type="source"
          position={Position.Bottom}
          className="process-node__bus-handle"
          style={{ left: `${port.leftPercent}%`, backgroundColor: port.colour }}
          aria-label={`${port.colourName} outgoing branch`}
          data-branch-colour={port.colourName}
        />
      )) : (
        <Handle type="source" position={Position.Bottom} />
      )}
    </article>
  )
}

export const ProcessNode = memo(ProcessNodeComponent)
