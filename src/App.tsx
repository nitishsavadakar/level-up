// The app's frame: login gate, navigation, and which page each address shows.
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { AuthProvider, useAuth } from './lib/auth'
import { DataProvider } from './lib/data'
import { LibraryProvider } from './lib/library'
import { Nav } from './components/Nav'
import { PinLock } from './components/PinLock'
import { Login } from './pages/Login'
import { Home } from './pages/Home'
import { Learn } from './pages/Learn'
import { TopicPage } from './pages/TopicPage'
import { ProjectPage } from './pages/ProjectPage'
import { ComingSoon } from './pages/ComingSoon'
import { Jobs } from './pages/Jobs'
import { Fitness } from './pages/Fitness'
import { German } from './pages/German'

function Shell() {
  const { session, loading } = useAuth()
  if (loading) return <div className="loading">Loading…</div>
  if (!session) return <Login />

  return (
    <PinLock key={session.user.id} userId={session.user.id}>
    <DataProvider key={session.user.id}>
      <LibraryProvider>
      <div className="shell">
        <Nav />
        <main className="content">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/learn" element={<Learn />} />
            <Route path="/learn/topic/:slug" element={<TopicPage />} />
            <Route path="/learn/project/:slug" element={<ProjectPage />} />
            <Route path="/fitness" element={<Fitness />} />
            <Route path="/german/*" element={<German />} />
            <Route path="/gym" element={<Navigate to="/fitness" replace />} />
            <Route path="/plans" element={<ComingSoon title="Plans" text="Goals → weekly plan → daily tasks." />} />
            <Route path="/jobs" element={<Jobs />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
      </LibraryProvider>
    </DataProvider>
    </PinLock>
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
