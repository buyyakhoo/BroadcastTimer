import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { clearInterval } from 'timers'
import { WebSocketServer } from 'ws'
import os from 'os';

const app = new Hono()

let timerState = {
  timeLeft: 600,
  timeInitial: 600,
  isRunning: false
}
let timerInterval: NodeJS.Timeout | null = null

let clientNum = 0;

app.get('/', (c) => {
  return c.text('Hello Hono!')
})

function getLocalIP() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]!) {
      // Skip internal (localhost) and non-IPv4 addresses
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return 'localhost';
}

const server = serve({
  fetch: app.fetch,
  port: 3000,
  hostname: '0.0.0.0'
}, (info) => {
  // const ip = getLocalIP()
  // console.log(`🚀 Server running!`);
  console.log(`   Local:   http://localhost:${info.port}`);
  // console.log(`   Network: http://${ip}:${info.port}`);
}) 

// attach WebSocketServer to the underlying http.Server (cast to satisfy TypeScript types)
const wss = new WebSocketServer({ server: server as unknown as import('http').Server })

const broadcast = () => {
  const payload = JSON.stringify({
    type: 'UPDATE',
    data: timerState
  })

  wss.clients.forEach((client) => {
    if (client.readyState === 1) {
      client.send(payload)
    }
  })
}

const startTimer = () => {
  if (timerState.isRunning) return

  timerState.isRunning = true
  broadcast()

  timerInterval = setInterval(() => {
    if (timerState.timeLeft > 0) {
      timerState.timeLeft--;
    } else {
      if (timerInterval) clearInterval(timerInterval)
      timerState.isRunning = false
    }
    broadcast()
  }, 1000)
}

const stopTimer = () => {
  if (timerInterval) clearInterval(timerInterval);
  timerState.isRunning = false
  timerState.timeLeft = timerState.timeInitial
  broadcast()
}

const pauseTimer = () => {
  if (timerInterval) clearInterval(timerInterval);
  timerState.isRunning = false
  broadcast()
}

const setTimer = (parsed: { type: string, data: number }) => {
  timerState.timeLeft = parsed.data
  timerState.timeInitial = parsed.data
  broadcast()
}

// use the wss so the variable is read and to handle connections
wss.on('connection', (ws) => {
  console.log(`New client connected! Now have ${++clientNum} client(s)`)

  ws.send(JSON.stringify({ type: '๊UPDATE', data: timerState }))

  ws.on('message', (message) => {
    const parsed = JSON.parse(message.toString())

    if (parsed.type === 'START') {
      startTimer()
    }

    if (parsed.type === 'STOP') {
      stopTimer()
    }

    if (parsed.type === 'PAUSE') {
      pauseTimer()
    }

    if (parsed.type === 'SET_TIME') {
      setTimer(parsed)
    }
  })

  ws.on('close', () => {
    console.log(`A client disconnected, now have (${--clientNum}) clients`)
  })
})