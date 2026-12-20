// The app's frame: login gate, navigation, and which page each address shows.
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { AuthProvider, useAuth } from './lib/auth'
import { DataProvider } from './lib/data'
import { Nav } from './components/Nav'
import { Login } from './pages/Login'
import { Home } from './pages/Home'
import { Learn } from './pages/Learn'
import { TopicPage } from './pages/TopicPage'
import { ProjectPage } from './pages/ProjectPage'
import { ComingSoon } from './pages/ComingSoon'

function Shell() {
  const { session, loading } = useAuth()
  if (loading) return <div className="loading">Loading…</div>
  if (!session) return <Login />

  return (
    <DataProvider key={session.user.id}>
      <div className="shell">
        <Nav />
        <main className="content">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/learn" element={<Learn />} />
            <Route path="/learn/topic/:slug" element={<TopicPage />} />
            <Route path="/learn/project/:slug" element={<ProjectPage />} />
            <Route path="/gym" element={<ComingSoon title="Gym & Nutrition" text="Workout log, weekly view and meal notes." />} />
            <Route path="/plans" element={<ComingSoon title="Plans" text="Goals → weekly plan → daily tasks." />} />
            <Route path="/jobs" element={<ComingSoon title="Job Applications" text="Company, role, status and next action for every application." />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </DataProvider>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Shell />
      </BrowserRouter>
    </AuthProvider>
  )
}
