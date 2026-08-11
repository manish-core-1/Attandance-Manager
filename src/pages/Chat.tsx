import { useState, useRef, useEffect } from 'react'
import { useLiveQuery, type ChatMessage } from '../lib/db'
import { db } from '../lib/db'
import { Button } from '../components/ui/button'
import { Send, Bot, User } from 'lucide-react'

export default function Chat() {
  const [input, setInput] = useState('')
  const messages = useLiveQuery<ChatMessage>('chatMessages')
  const messagesEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // Simple local parser
  const handleQuery = async (query: string) => {
    // Basic regex to find "Ask me to [action] at [HH:mm]"
    const timeMatch = query.match(/(?:at|around) (\d{1,2}:\d{2})/i)
    const actionMatch = query.match(/(?:ask me to|remind me to|ask me if i) (.*?)(?: at| around| today| tomorrow|$)/i)

    if (timeMatch && actionMatch) {
      const time = timeMatch[1]
      const action = actionMatch[1]
      
      await db.customNotifications.add({
        title: 'Query Reminder',
        body: `Did you ${action}?`,
        scheduledDate: new Date().toISOString().split('T')[0],
        scheduledTime: time,
        options: ['Yes', 'No'],
        status: 'pending'
      })

      return `Got it! I'll ask you if you ${action} at ${time}. You can reply directly from the notification.`
    }

    if (query.toLowerCase().includes('hello') || query.toLowerCase().includes('hi')) {
      return "Hello! I am your Attendance Assistant. You can tell me to remind you about something at a specific time, like: 'Ask me if I studied Math at 18:00'."
    }

    return "I'm a simple assistant right now. Try saying: 'Ask me to complete homework at 17:30'."
  }

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim()) return

    const userText = input.trim()
    setInput('')

    // Save user message
    await db.chatMessages.add({
      text: userText,
      sender: 'user',
      timestamp: Date.now()
    })

    // Parse and get bot reply
    const botReply = await handleQuery(userText)

    // Delay bot reply slightly for realism
    setTimeout(async () => {
      await db.chatMessages.add({
        text: botReply,
        sender: 'bot',
        timestamp: Date.now()
      })
    }, 500)
  }

  return (
    <div className="flex flex-col h-[calc(100vh-120px)] md:h-[calc(100vh-80px)]">
      <div className="mb-4">
        <h1 className="text-3xl font-bold tracking-tight">Assistant</h1>
        <p className="text-muted-foreground mt-1">Schedule custom interactive notifications.</p>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-muted/30 rounded-2xl border mb-4 shadow-inner">
        {!messages || messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center opacity-50">
            <Bot className="w-12 h-12 mb-2" />
            <p>Say "Hi" to get started!</p>
          </div>
        ) : (
          messages.map(msg => (
            <div key={msg.id} className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`flex max-w-[80%] items-end gap-2 ${msg.sender === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
                <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${msg.sender === 'user' ? 'bg-primary text-primary-foreground' : 'bg-muted border'}`}>
                  {msg.sender === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                </div>
                <div className={`px-4 py-3 rounded-2xl text-sm shadow-sm ${msg.sender === 'user' ? 'bg-primary text-primary-foreground rounded-br-sm' : 'bg-background border rounded-bl-sm'}`}>
                  {msg.text}
                </div>
              </div>
            </div>
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      <form onSubmit={handleSend} className="flex gap-2">
        <input 
          value={input} 
          onChange={e => setInput(e.target.value)} 
          placeholder="Ask me to..." 
          className="flex-1 h-12 rounded-xl border border-input bg-background px-4 text-sm focus:border-primary outline-none transition-all shadow-sm" 
        />
        <Button type="submit" className="h-12 w-12 rounded-xl p-0 shrink-0 shadow-sm">
          <Send className="w-5 h-5" />
        </Button>
      </form>
    </div>
  )
}
