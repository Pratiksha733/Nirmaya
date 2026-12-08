import Card from '../components/Card';

function DashboardLayout({
  sidebarHeader,
  sidebarMeta,
  navItems = [],
  activeNavId,
  onSelectNav,
  sidebarFooter,
  children,
}) {
  return (
    <section className="section">
      <div className="container">
        <div className="dashboard-layout">
          <aside className="dashboard-sidebar">
            <Card elevated>
              {sidebarHeader}
              {sidebarMeta}

              {navItems.length > 0 && (
                <nav className="dashboard-nav" aria-label="Dashboard navigation">
                  {navItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`dashboard-nav-btn ${activeNavId === item.id ? 'active' : ''}`}
                      onClick={() => onSelectNav(item.id)}
                    >
                      <span>{item.label}</span>
                      {item.badge !== undefined && (
                        <span
                          className={`pill ${
                            activeNavId === item.id ? 'pill-terracotta' : 'pill-primary'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  ))}
                </nav>
              )}

              {sidebarFooter}
            </Card>
          </aside>

          <div className="dashboard-main">{children}</div>
        </div>
      </div>
    </section>
  );
}

export default DashboardLayout;
