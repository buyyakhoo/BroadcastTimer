<script lang="ts">
    import "../app.css";
    import { onDestroy, onMount } from 'svelte';
        
    // State
    let timeLeft = 0;
    let isRunning = false;

    let inputHours = 0;
    let inputMinutes = 10;
    let inputSeconds = 0;

    let socket: WebSocket;
    let isConnected = false;
    let reconnectAttempts = 0;
    let reconnectTimeout: NodeJS.Timeout | null = null;
    let connectionTimeout: NodeJS.Timeout | null = null;
    let shouldReconnect = true

    const RECONNECT_DELAY = 2000;
    const CONNECTION_TIMEOUT = 5000;
    // const WS_URL = 'ws://192.168.100.13:3000';

    // Reactive formatted time (MM:SS)
    $: hours = Math.floor(timeLeft / 3600).toString().padStart(2, '0');
    $: minutes = (Math.floor((timeLeft % 3600) / 60)).toString().padStart(2, '0');
    $: seconds = (timeLeft % 60).toString().padStart(2, '0');

    $: {
        if (!isRunning) {
            inputHours = Math.floor(timeLeft / 3600)
            inputMinutes = Math.floor((timeLeft % 3600) / 60)
            inputSeconds = timeLeft % 60;
        }
    }

    $: if (!isConnected && shouldReconnect) {
        if (reconnectTimeout) clearTimeout(reconnectTimeout);
        
        reconnectTimeout = setTimeout(() => {
            if (!isConnected && shouldReconnect) {
                reconnectAttempts++;
                console.log(`Reconnection attempt #${reconnectAttempts}...`);
                connectWebSocket();
            }
        }, RECONNECT_DELAY);
    }

    function connectWebSocket() {
        if (socket && (socket.readyState === WebSocket.CONNECTING || socket.readyState === WebSocket.OPEN)) return
        if (connectionTimeout) clearTimeout(connectionTimeout)

        console.log("Attempting to connect to WebSocket...")
        try {
            socket = new WebSocket(import.meta.env.VITE_WS_URL);

            connectionTimeout = setTimeout(() => {
                console.log("⏱️ Connection timeout - retrying...");
                if (socket && socket.readyState !== WebSocket.OPEN) {
                    socket.close();
                }
            }, CONNECTION_TIMEOUT);

            socket.onopen = () => {
                console.log("Connected to Broadcast Server")
                isConnected = true;
                reconnectAttempts = 0;

                if (connectionTimeout) {
                    clearTimeout(connectionTimeout)
                    connectionTimeout = null
                }

                if (reconnectTimeout) {
                    clearTimeout(reconnectTimeout)
                    reconnectTimeout = null
                }
            }

            socket.onmessage = (event) => {
                const msg = JSON.parse(event.data)

                if (msg.type === 'UPDATE') {
                    timeLeft = msg.data.timeLeft
                    isRunning = msg.data.isRunning
                }
            }

            socket.onclose = () => {
                console.log("Disconnected");
                isConnected = false;
                
                if (connectionTimeout) {
                    clearTimeout(connectionTimeout);
                    connectionTimeout = null;
                }
            }

            socket.onerror = (error) => {
                console.error("WebSocket Error:", error);
                isConnected = false;
            }
        } catch (error) {
            console.error("WebSocket Connection Error: ", error);
            isConnected = false;

            if (connectionTimeout) {
                clearTimeout(connectionTimeout)
                connectionTimeout = null
            }
        }
    }

    onMount(() => {
        connectWebSocket();
    })

    function toggleTimer() {
        if (!socket || socket.readyState !== WebSocket.OPEN) return;

        if (isRunning) {
            stopTimer()
        } else {
            startTimer()
        }
    }
    function startTimer() {
        socket.send(JSON.stringify({ type: 'START' }));
    }

    function stopTimer() {
        socket.send(JSON.stringify({ type: 'STOP' }))
    }

    function pauseTimer() {
        if (!socket || socket.readyState !== WebSocket.OPEN) return;
        socket.send(JSON.stringify({ type: 'PAUSE' }))
    }

    function updateTime() {
        if (!socket || socket.readyState !== WebSocket.OPEN) return;
        if (isRunning) return; 
        
        // Validate inputs
        if (inputHours < 0) inputHours = 0;
        if (inputHours > 23) inputHours = 23; // Max 23 hours
        if (inputMinutes < 0) inputMinutes = 0;
        if (inputMinutes > 59) inputMinutes = 59;
        if (inputSeconds < 0) inputSeconds = 0;
        if (inputSeconds > 59) inputSeconds = 59;
        
        const totalSeconds = inputHours * 3600 + inputMinutes * 60 + inputSeconds;
        
        // Don't allow 0 seconds
        if (totalSeconds === 0) return;
        
        // Send to server
        socket.send(JSON.stringify({ 
            type: 'SET_TIME', 
            data: totalSeconds 
        }));
    }

    onDestroy(() => {
        shouldReconnect = false;

        if (reconnectTimeout) {
            clearTimeout(reconnectTimeout)
            reconnectTimeout = null
        }

        if (connectionTimeout) {
            clearTimeout(connectionTimeout)
            connectionTimeout = null
        }

        if (socket) socket.close();
    });
</script>

<div class="hero min-h-screen bg-base-200">
    <div class="hero-content text-center flex-col">

        <!-- Time Setting Controls -->
        <div class="card bg-base-100 shadow-xl p-4 sm:p-6 mb-8">
            <h2 class="text-2xl font-bold mb-4">Set Timer</h2>
            <div class="flex gap-4 flex-col sm:flex-row items-center justify-center">
                <div class="form-control">
                    <label class="label" for="hours-input">
                        <span class="label-text">Hours</span>
                    </label>
                    <input 
                        id="hours-input"
                        type="number" 
                        class="input input-bordered w-24 text-center"
                        bind:value={inputHours}
                        on:change={updateTime}
                        disabled={isRunning || !isConnected}
                        min="0"
                        max="23"
                    />
                </div>
                <div class="form-control">
                    <label class="label" for="minutes-input">
                        <span class="label-text">Minutes</span>
                    </label>
                    <input 
                        id="minutes-input"
                        type="number" 
                        class="input input-bordered w-24 text-center"
                        bind:value={inputMinutes}
                        on:change={updateTime}
                        disabled={isRunning || !isConnected}
                        min="0"
                        max="59"
                    />
                </div>
                <div class="form-control">
                    <label class="label" for="seconds-input">
                        <span class="label-text">Seconds</span>
                    </label>
                    <input 
                        id="seconds-input"
                        type="number" 
                        class="input input-bordered w-24 text-center"
                        bind:value={inputSeconds}
                        on:change={updateTime}
                        disabled={isRunning || !isConnected}
                        min="0"
                        max="59"
                    />
                </div>
            </div>
        </div>
        
        <!-- Timer Display -->
        <!-- font-mono prevents jitter when numbers change -->
        <div class="text-6xl sm:text-9xl font-mono font-bold mb-8 tracking-tighter">
            {hours}:{minutes}:{seconds}
        </div>

        <!-- Button -->
        <button 
            on:click={toggleTimer}
            class="btn btn-lg btn-wide rounded-full text-2xl shadow-lg transition-all
                    {isRunning 
                    ? 'btn-error' 
                    : 'btn-success text-white'}"
            disabled={!isConnected} 
        >
            {isRunning ? 'Stop Broadcast' : 'Start Broadcast'}
        </button>

        {#if isRunning}
            <button
                on:click={pauseTimer}
                class="btn btn-lg btn-wide rounded-full text-2xl shadow-lg transition-all
                        {isRunning 
                        ? 'btn-warning' 
                        : 'btn-success text-white'}"
                disabled={!isConnected} 
            >
                Pause Broadcast     
            </button>
        {/if}

        <p class="mt-4 text-sm opacity-50">
            Status: {isConnected ? '🟢 Connected' : '🟡 Connecting...'}
        </p>

    </div>
</div>
