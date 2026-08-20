import { memo } from 'react'
import { BaseEdge, getSmoothStepPath, type EdgeProps } from '@xyflow/react'
import type { AnimatedFlowEdge as AnimatedFlowEdgeType } from '../../domain/graph/types'

function AnimatedFlowEdgeComponent({
  id,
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
  const busRoute = data?.busRoute
  const routedEdgePath = busRoute
    ? `M ${sourceX},${sourceY} L ${sourceX},${busRoute.busY} L ${targetX},${busRoute.busY} L ${targetX},${targetY}`
    : edgePath
  const branchEndpointPath = busRoute
    ? `M ${sourceX},${sourceY} L ${sourceX},${busRoute.busY} M ${targetX},${busRoute.busY} L ${targetX},${targetY}`
    : edgePath
  const busPath = busRoute
    ? `M ${busRoute.busStartX},${busRoute.busY} L ${busRoute.busEndX},${busRoute.busY}`
    : undefined
  const activities = Object.values(data?.activities ?? {})
  const activeActivities = activities.filter((activity) => activity.status === 'active')
  const failedActivity = activities.find((activity) => activity.status === 'failed')
  const completedActivity = [...activities]
    .reverse()
    .find((activity) => activity.status === 'completed')
  const settledActivity = failedActivity ?? completedActivity

  return (
    <g
      aria-label={busRoute
        ? `${busRoute.colourName} branch connection`
        : `Connection ${id}`}
      data-bus-group={busRoute?.groupId}
      data-branch-colour={busRoute?.colourName}
    >
      {busRoute ? (
        <>
          {busRoute.busOwner && busPath && (
            <BaseEdge path={busPath} className="flow-edge flow-edge--bus" />
          )}
          <BaseEdge
            path={branchEndpointPath}
            className="flow-edge flow-edge--branch"
            style={{ stroke: busRoute.colour }}
          />
        </>
      ) : (
        <BaseEdge path={edgePath} className="flow-edge flow-edge--base" />
      )}
      {settledActivity && activeActivities.length === 0 && (
        <BaseEdge
          path={routedEdgePath}
          className={`flow-edge flow-edge--${settledActivity.status}`}
          style={{ stroke: settledActivity.colour }}
        />
      )}
      {activeActivities.map((activity) => (
        <g key={activity.runId}>
          <BaseEdge
            path={routedEdgePath}
            className="flow-edge flow-edge--active"
            style={{ stroke: activity.colour }}
          />
          <circle className="edge-particle" r="5" fill={activity.colour}>
            <animateMotion dur="1.1s" repeatCount="indefinite" path={routedEdgePath} />
          </circle>
        </g>
      ))}
    </g>
  )
}

export const AnimatedFlowEdge = memo(AnimatedFlowEdgeComponent)
