// The navigation: a bottom bar on the phone, a left sidebar on the laptop (switched by CSS).
import { NavLink } from 'react-router'

const items = [
  { to: '/', label: 'Home', icon: '🏠', ready: true },
  { to: '/learn', label: 'Learn', icon: '📘', ready: true },
  { to: '/gym', label: 'Gym', icon: '🏋️', ready: false },
  { to: '/plans', label: 'Plans', icon: '📅', ready: false },
  { to: '/jobs', label: 'Jobs', icon: '💼', ready: false },
]

export function Nav() {
  return (
    <nav className="nav" aria-label="Main">
      <div className="nav-brand">Learning Hub</div>
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === '/'}
          className={({ isActive }) => `nav-item${isActive ? ' active' : ''}${item.ready ? '' : ' soon'}`}
        >
          <span className="nav-icon" aria-hidden="true">{item.icon}</span>
          <span className="nav-label">{item.label}</span>
        </NavLink>
      ))}
    </nav>
  )
}
