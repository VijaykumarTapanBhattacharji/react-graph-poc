import type { ReactNode } from 'react'

type DashboardShellProps = {
  children: ReactNode
  nodeCount: number
  edgeCount: number
  revision: number
}

const navigationItems = [
  { shortLabel: 'OV', label: 'Overview', active: false },
  { shortLabel: 'PG', label: 'Process graph', active: true },
  { shortLabel: 'EX', label: 'Executions', active: false },
  { shortLabel: 'EV', label: 'Event stream', active: false },
] as const

export function DashboardShell({
  children,
  nodeCount,
  edgeCount,
  revision,
}: DashboardShellProps) {
  return (
    <div className="dashboard-shell">
      <aside className="dashboard-sidebar">
        <div className="dashboard-brand" aria-label="Flow operations">
          <span className="dashboard-brand__mark" aria-hidden="true">F</span>
          <span className="dashboard-brand__name">Flow operations</span>
        </div>
        <nav className="dashboard-navigation" aria-label="Dashboard navigation">
          <p className="dashboard-navigation__label">Workspace</p>
          {navigationItems.map((item) => (
            <button
              key={item.label}
              type="button"
              className={`dashboard-navigation__item${item.active ? ' is-active' : ''}`}
              aria-label={item.label}
              aria-current={item.active ? 'page' : undefined}
            >
              <span className="dashboard-navigation__icon" aria-hidden="true">
                {item.shortLabel}
              </span>
              <span className="dashboard-navigation__text">{item.label}</span>
            </button>
          ))}
        </nav>
        <div className="dashboard-sidebar__footer">
          <span className="status-dot" aria-hidden="true" />
          <span className="dashboard-sidebar__footer-text">Mock stream connected</span>
        </div>
      </aside>

      <header className="dashboard-header">
        <div className="dashboard-header__title">
          <p>Process observability</p>
          <h1>Execution topology</h1>
        </div>
        <dl className="dashboard-metrics" aria-label="Graph status">
          <div>
            <dt>Topology</dt>
            <dd>{nodeCount} nodes · {edgeCount} edges</dd>
          </div>
          <div>
            <dt>Layout</dt>
            <dd>ELK · top to bottom</dd>
          </div>
          <div>
            <dt>Revision</dt>
            <dd>{revision}</dd>
          </div>
        </dl>
      </header>

      <main className="dashboard-content">
        {children}
      </main>
    </div>
  )
}
