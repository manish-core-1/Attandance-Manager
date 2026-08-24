import { useState } from 'react'
import { useSettingsStore } from '../lib/store'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/card'
import { Button } from '../components/ui/button'
import { db } from '../lib/db'
import { Moon, Sun, Monitor, Bell, Bug } from 'lucide-react'

export default function Settings() {
  const { theme, setTheme, notificationsEnabled, setNotificationsEnabled } = useSettingsStore()
  const [debugLog, setDebugLog] = useState<string | null>(null);
  const [isDebugging, setIsDebugging] = useState(false);

  const handleNotificationRequest = async () => {
    if (!('Notification' in window)) {
      alert("This browser does not support desktop notification");
      return;
    }
    
    if (Notification.permission === 'granted') {
      setNotificationsEnabled(true);
    } else if (Notification.permission !== 'denied') {
      const permission = await Notification.requestPermission();
      if (permission === 'granted') {
        setNotificationsEnabled(true);
      }
    }
  }

  const testInteractiveNotification = async () => {
    if ('serviceWorker' in navigator && notificationsEnabled) {
      const registration = await navigator.serviceWorker.ready
      
      // We need a dummy subject ID to test actions. If none, pass a mock one.
      const subjects = await db.subjects.toArray()
      const subjectId = subjects.length > 0 ? subjects[0].id : 'mock_subject_id'
      const subjectName = subjects.length > 0 ? subjects[0].name : "Thermodynamics"

      registration.showNotification(`Class Ended: ${subjectName}`, {
        body: `Did you attend your ${subjectName} class today?`,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        data: {
          subjectId: subjectId,
          type: 'AFTER_CLASS'
        },
        actions: [
          { action: 'mark_present', title: '✅ Present' },
          { action: 'mark_absent', title: '❌ Absent' },
          { action: 'mark_cancelled', title: '🚫 Cancelled' }
        ]
      } as any)
    }
  }

  return (
    <div className="space-y-8 pb-10">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground mt-1">Manage your app preferences.</p>
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Appearance</CardTitle>
            <CardDescription>Customize how the app looks.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col sm:flex-row gap-4">
            <Button 
              variant={theme === 'light' ? 'default' : 'outline'} 
              onClick={() => setTheme('light')}
              className="w-full gap-2"
            >
              <Sun className="w-4 h-4" /> Light
            </Button>
            <Button 
              variant={theme === 'dark' ? 'default' : 'outline'} 
              onClick={() => setTheme('dark')}
              className="w-full gap-2"
            >
              <Moon className="w-4 h-4" /> Dark
            </Button>
            <Button 
              variant={theme === 'system' ? 'default' : 'outline'} 
              onClick={() => setTheme('system')}
              className="w-full gap-2"
            >
              <Monitor className="w-4 h-4" /> System
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Notifications</CardTitle>
            <CardDescription>Get reminded before and after classes.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className={`p-3 rounded-full ${notificationsEnabled ? 'bg-primary/20 text-primary' : 'bg-muted text-muted-foreground'}`}>
                  <Bell className="w-6 h-6" />
                </div>
                <div>
                  <div className="font-semibold text-lg">Push Notifications</div>
                  <div className="text-sm text-muted-foreground font-medium">{notificationsEnabled ? 'Enabled' : 'Disabled'}</div>
                </div>
              </div>
              <div className="flex flex-col gap-2 w-full sm:w-auto">
                <Button 
                  variant={notificationsEnabled ? "destructive" : "default"}
                  onClick={notificationsEnabled ? () => setNotificationsEnabled(false) : handleNotificationRequest}
                  className="w-full"
                >
                  {notificationsEnabled ? 'Disable Notifications' : 'Enable Notifications'}
                </Button>
                {notificationsEnabled && (
                  <Button variant="outline" onClick={testInteractiveNotification} className="w-full whitespace-normal h-auto py-2">
                    Send Test Interactive Notification
                  </Button>
                )}
              </div>
            </div>
            {Notification.permission === 'denied' && (
              <p className="text-sm text-destructive mt-4 p-3 bg-destructive/10 rounded-md border border-destructive/20 font-medium">
                Notifications are blocked by your browser. You need to enable them in your browser settings.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Debug Section */}
        <Card className="border-orange-500/50 bg-orange-500/5 dark:bg-orange-950/20">
          <CardHeader>
            <CardTitle className="text-orange-500 flex items-center gap-2">
              <Bug className="w-5 h-5" /> Debug Background Pushes
            </CardTitle>
            <CardDescription>
              Test your Netlify backend function to see why notifications fail when the app is closed.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button 
              variant="outline" 
              className="w-full border-orange-500/50 hover:bg-orange-500/10 text-orange-600 dark:text-orange-400"
              disabled={isDebugging}
              onClick={async () => {
                setIsDebugging(true);
                setDebugLog("Pinging Netlify Cron Job...");
                try {
                  const res = await fetch('/.netlify/functions/notify');
                  const text = await res.text();
                  setDebugLog(`Status: ${res.status}\n\nResponse:\n${text}`);
                } catch (e: any) {
                  setDebugLog(`Network Error:\n${e.message}\nMake sure you are testing this on the deployed Netlify URL, not localhost.`);
                } finally {
                  setIsDebugging(false);
                }
              }}
            >
              {isDebugging ? 'Running...' : 'Trigger Netlify Cron Job Manually'}
            </Button>
            
            {debugLog && (
              <pre className="mt-4 p-4 bg-black/80 text-green-400 rounded-md text-xs overflow-x-auto whitespace-pre-wrap font-mono">
                {debugLog}
              </pre>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
