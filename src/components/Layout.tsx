import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom'
import { Home, Calendar, Settings, BarChart2, Bell } from 'lucide-react'
import { cn } from '../lib/utils'
import { useSettingsStore } from '../lib/store'
import { useEffect } from 'react'
import { NotificationScheduler } from './NotificationScheduler'

export function Layout() {
  const { theme } = useSettingsStore()
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    const root = window.document.documentElement
    root.classList.remove('light', 'dark')
    if (theme === 'system') {
      const systemTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
      root.classList.add(systemTheme)
    } else {
      root.classList.add(theme)
    }
  }, [theme])

  const navItems = [
    { to: "/dashboard", icon: Home, label: "Home" },
    { to: "/timetable", icon: Calendar, label: "Timetable" },
    { to: "/statistics", icon: BarChart2, label: "Statistics" },
    { to: "/reminders", icon: Bell, label: "Reminders" },
  ]

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-background">
      <NotificationScheduler />
      
      {/* Mobile Top Nav */}
      <header className="md:hidden flex items-center justify-between h-14 px-4 glass border-b border-border/50 sticky top-0 z-50 shrink-0">
         <div className="font-bold text-lg tracking-tight bg-gradient-to-br from-primary to-blue-500 bg-clip-text text-transparent">Attandance.</div>
         <button 
           onClick={() => {
             if (location.pathname === '/settings') {
               navigate(-1); // Try to go back
               // Fallback if history is empty is tricky, but within a PWA session, back works well
               setTimeout(() => {
                 if (location.pathname === '/settings') navigate('/dashboard');
               }, 100);
             } else {
               navigate('/settings');
             }
           }} 
           className={cn(
             "transition-colors",
             location.pathname === '/settings' ? "text-primary" : "text-muted-foreground hover:text-foreground"
           )}
         >
           <Settings className="w-6 h-6" />
         </button>
      </header>

      <main className="flex-1 overflow-y-auto pb-20 md:pb-0 md:pl-64">
        <div className="container mx-auto p-4 md:p-8 animate-in fade-in duration-500">
          <Outlet />
        </div>
      </main>
      
      {/* Mobile Bottom Nav */}
      <nav className="fixed bottom-0 w-full glass border-t border-border/50 md:hidden z-50 rounded-t-2xl shadow-lg">
        <div className="flex justify-around items-center h-16 px-2">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn("flex flex-col items-center justify-center w-full h-full space-y-1 transition-all duration-300", 
                isActive ? "text-primary scale-110" : "text-muted-foreground hover:text-foreground")
              }
            >
              <item.icon className="w-5 h-5" />
              <span className="text-[10px] font-medium">{item.label}</span>
            </NavLink>
          ))}
        </div>
      </nav>

      {/* Desktop Sidebar */}
      <nav className="hidden md:flex flex-col w-64 h-screen fixed left-0 top-0 glass border-r border-border/50 z-50">
        <div className="p-6 pt-8">
          <h1 className="text-2xl font-black tracking-tight bg-gradient-to-br from-primary to-blue-500 bg-clip-text text-transparent">Attandance.</h1>
          <p className="text-sm text-muted-foreground font-medium mt-1">Smart Manager</p>
        </div>
        <div className="flex flex-col space-y-2 px-4 flex-1 mt-4">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn("flex items-center space-x-3 px-4 py-3 rounded-xl transition-all duration-300", 
                isActive ? "bg-primary/10 text-primary font-semibold shadow-sm" : "text-muted-foreground hover:bg-accent hover:text-foreground")
              }
            >
              {({ isActive }) => (
                <>
                  <item.icon className={cn("w-5 h-5", isActive ? "animate-pulse" : "")} />
                  <span>{item.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
        <div className="p-4 mt-auto border-t border-border/50">
          <button
            onClick={() => {
              if (location.pathname === '/settings') {
                navigate(-1);
                setTimeout(() => { if (location.pathname === '/settings') navigate('/dashboard'); }, 100);
              } else {
                navigate('/settings');
              }
            }}
            className={cn(
              "flex items-center space-x-3 px-4 py-3 rounded-xl transition-all duration-300 w-full",
              location.pathname === '/settings' ? "bg-primary/10 text-primary font-semibold shadow-sm" : "text-muted-foreground hover:bg-accent hover:text-foreground"
            )}
          >
            <Settings className="w-5 h-5" />
            <span>Settings</span>
          </button>
        </div>
      </nav>
    </div>
  )
}
