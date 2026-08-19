type GraphToolbarProps = {
  isDemoRunning: boolean
  onAddNode: () => void
  onFitView: () => void
  onPlayPath: () => void
  onReset: () => void
}

export function GraphToolbar({
  isDemoRunning,
  onAddNode,
  onFitView,
  onPlayPath,
  onReset,
}: GraphToolbarProps) {
  return (
    <div className="graph-toolbar" aria-label="Graph actions">
      <button type="button" onClick={onAddNode}>Add node</button>
      <button type="button" onClick={onPlayPath} disabled={isDemoRunning}>
        {isDemoRunning ? 'Path running…' : 'Play 1 → 2 → 5'}
      </button>
      <button type="button" onClick={onFitView}>Fit graph</button>
      <button type="button" onClick={onReset}>Reset demo</button>
    </div>
  )
}
