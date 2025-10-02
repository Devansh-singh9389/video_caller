import React, { useState, useRef, useEffect } from 'react'

function App() {
  const [room, setRoom] = useState('')
  const [joined, setJoined] = useState(false)
  const [isInitiator, setIsInitiator] = useState(false)
  const [connectionStatus, setConnectionStatus] = useState('')
  const localVideoRef = useRef(null)
  const remoteVideoRef = useRef(null)
  const peerConnectionRef = useRef(null)
  const socketRef = useRef(null)
  const localStreamRef = useRef(null)

  const handleJoin = () => {
    if (room) setJoined(true)
  }

  useEffect(() => {
    if (!joined) return

    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const wsUrl = `${wsProtocol}//${window.location.hostname}:8000/ws/${room}`
    socketRef.current = new WebSocket(wsUrl)

    socketRef.current.onopen = () => {
      console.log('WebSocket connected')
      startWebRTC()
    }

    socketRef.current.onmessage = async (event) => {
      const message = JSON.parse(event.data)
      if (message.type === 'role') {
        setIsInitiator(message.isInitiator)
        return
      }
      handleSignalingMessage(message)
    }

    socketRef.current.onclose = () => console.log('WebSocket disconnected')
    socketRef.current.onerror = (error) => console.error('WebSocket error:', error)

    return () => {
      if (localStreamRef.current) localStreamRef.current.getTracks().forEach(track => track.stop())
      if (peerConnectionRef.current) peerConnectionRef.current.close()
      if (socketRef.current) socketRef.current.close()
    }
  }, [joined])

  const startWebRTC = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true })
      localStreamRef.current = stream
      localVideoRef.current.srcObject = stream

      const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] })
      peerConnectionRef.current = pc

      stream.getTracks().forEach(track => pc.addTrack(track, stream))

      pc.onicecandidate = e => {
        if (e.candidate) sendMessage({ type: 'ice', candidate: e.candidate })
      }

      pc.ontrack = e => {
        remoteVideoRef.current.srcObject = e.streams[0]
      }

      pc.oniceconnectionstatechange = () => setConnectionStatus(pc.iceConnectionState)

      if (!isInitiator) {
        const offer = await pc.createOffer()
        await pc.setLocalDescription(offer)
        sendMessage({ type: 'offer', offer })
      }
    } catch (err) {
      console.error(err)
    }
  }

  const handleSignalingMessage = async (message) => {
    const pc = peerConnectionRef.current
    if (!pc) return
    if (message.type === 'offer') {
      await pc.setRemoteDescription(new RTCSessionDescription(message.offer))
      const answer = await pc.createAnswer()
      await pc.setLocalDescription(answer)
      sendMessage({ type: 'answer', answer })
    } else if (message.type === 'answer') {
      await pc.setRemoteDescription(new RTCSessionDescription(message.answer))
    } else if (message.type === 'ice') {
      await pc.addIceCandidate(new RTCIceCandidate(message.candidate))
    }
  }

  const sendMessage = msg => {
    if (socketRef.current?.readyState === WebSocket.OPEN) socketRef.current.send(JSON.stringify(msg))
  }

  return (
    <div style={{ padding: '20px' }}>
      {!joined ? (
        <div>
          <input placeholder="Room Name" value={room} onChange={e => setRoom(e.target.value)} />
          <button onClick={handleJoin}>Join Room</button>
        </div>
      ) : (
        <div>
          <h2>Local Video</h2>
          <video ref={localVideoRef} autoPlay playsInline muted style={{ width: 300 }} />
          <h2>Remote Video</h2>
          <video ref={remoteVideoRef} autoPlay playsInline style={{ width: 300 }} />
          <p>Status: {connectionStatus || (isInitiator ? 'Waiting...' : 'Connecting...')}</p>
        </div>
      )}
    </div>
  )
}

export default App
