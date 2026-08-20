import { DashboardShell } from './components/dashboard/DashboardShell'
import { GraphCanvas } from './components/graph/GraphCanvas'
import { useProcessGraph } from './features/processGraph/useProcessGraph'
import './App.css'

function App() {
  const graph = useProcessGraph()

  return (
    <DashboardShell
      nodeCount={graph.nodeCount}
      edgeCount={graph.edgeCount}
      revision={graph.revision}
    >
      {graph.layoutError && (
        <div className="error-banner" role="alert">
          ELK could not arrange the graph: {graph.layoutError}
        </div>
      )}
      <section className="graph-region" aria-label="Process graph">
        <GraphCanvas
          nodes={graph.nodes}
          edges={graph.edges}
          isDemoRunning={graph.isDemoRunning}
          onAddNode={graph.addNode}
          onPlayPath={graph.playDemoPath}
          onReset={graph.resetDemo}
        />
      </section>
    </DashboardShell>
  )
}

export default App
