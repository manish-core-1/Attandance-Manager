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
import { onAuthStateChanged, signInAnonymously } from 'firebase/auth'
import { useSettingsStore } from './lib/store'

/* 
// Kept for future use if email login is needed again
function PrivateRoute({ children }: { children: React.ReactNode }) {
  const user = useSettingsStore(state => state.user)
  if (!user) return <Navigate to="/login" replace />
  return <>{children}</>
}
*/

export default function App() {
  const setUser = useSettingsStore(state => state.setUser)
  const user = useSettingsStore(state => state.user)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        setUser(currentUser)
        setLoading(false)
      } else {
        // Automatically use anonymous auth to bypass login
        try {
          await signInAnonymously(auth)
        } catch (err) {
          console.error("Auth failed:", err)
          setLoading(false)
        }
      }
    })
    return () => unsubscribe()
  }, [setUser])

  if (loading || !user) {
    return <div className="min-h-screen flex items-center justify-center font-bold text-lg text-primary animate-pulse">Loading Attendance...</div>
  }

  return (
    <BrowserRouter>
      <Routes>
        {/* <Route path="/login" element={<Login />} /> */}
        {/* <Route path="/" element={<PrivateRoute><Layout /></PrivateRoute>}> */}
        <Route path="/" element={<Layout />}>
          <Route index element={<Navigate to={`/dashboard${window.location.search}`} replace />} />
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
