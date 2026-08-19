import { memo } from 'react'
import { BaseEdge, getSmoothStepPath, type EdgeProps } from '@xyflow/react'
import type { AnimatedFlowEdge as AnimatedFlowEdgeType } from '../../domain/graph/types'

function AnimatedFlowEdgeComponent({
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
}: EdgeProps<AnimatedFlowEdgeType>) {
  const [edgePath] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: 12,
  })
  const activities = Object.values(data?.activities ?? {})
  const activeActivities = activities.filter((activity) => activity.status === 'active')
  const failedActivity = activities.find((activity) => activity.status === 'failed')
  const completedActivity = [...activities]
    .reverse()
    .find((activity) => activity.status === 'completed')
  const settledActivity = failedActivity ?? completedActivity

  return (
    <>
      <BaseEdge path={edgePath} className="flow-edge flow-edge--base" />
      {settledActivity && activeActivities.length === 0 && (
        <BaseEdge
          path={edgePath}
          className={`flow-edge flow-edge--${settledActivity.status}`}
          style={{ stroke: settledActivity.colour }}
        />
      )}
      {activeActivities.map((activity) => (
        <g key={activity.runId}>
          <BaseEdge
            path={edgePath}
            className="flow-edge flow-edge--active"
            style={{ stroke: activity.colour }}
          />
          <circle className="edge-particle" r="5" fill={activity.colour}>
            <animateMotion dur="1.1s" repeatCount="indefinite" path={edgePath} />
          </circle>
        </g>
      ))}
    </>
  )
}

export const AnimatedFlowEdge = memo(AnimatedFlowEdgeComponent)
