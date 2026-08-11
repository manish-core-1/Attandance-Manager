import { useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Layout } from './components/Layout'
import Dashboard from './pages/Dashboard'
import Timetable from './pages/Timetable'
import Statistics from './pages/Statistics'
import Settings from './pages/Settings'
import Reminders from './pages/Reminders'
import Login from './pages/Login'
import { auth } from './lib/firebase'
import { onAuthStateChanged } from 'firebase/auth'
import { useSettingsStore } from './lib/store'

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const user = useSettingsStore(state => state.user)
  if (!user) return <Navigate to="/login" replace />
  return <>{children}</>
}

export default function App() {
  const setUser = useSettingsStore(state => state.setUser)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser)
      setLoading(false)
    })
    return () => unsubscribe()
  }, [setUser])

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center">Loading...</div>
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<PrivateRoute><Layout /></PrivateRoute>}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="timetable" element={<Timetable />} />
          <Route path="statistics" element={<Statistics />} />
          <Route path="settings" element={<Settings />} />
          <Route path="reminders" element={<Reminders />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
