// A small parchment-styled overlay: the title, the subtitle and a hint for the controls.
import React from 'react'

const panel: React.CSSProperties = {
  position: 'absolute',
  top: 14,
  left: 14,
  padding: '12px 16px',
  background: 'linear-gradient(160deg, rgba(233,219,186,0.94), rgba(206,184,140,0.92))',
  border: '2px solid rgba(60,40,18,0.55)',
  borderRadius: 6,
  boxShadow: '0 6px 20px rgba(0,0,0,0.4)',
  color: '#2c1b18',
  fontFamily: 'Georgia, serif',
  pointerEvents: 'none',
  maxWidth: 260,
}

export default function Hud() {
  return (
    <div style={panel}>
      <div style={{ fontSize: 17, fontWeight: 'bold', letterSpacing: '0.3px' }}>
        1776: The Road To Independence
      </div>
      <div style={{ fontSize: 11, opacity: 0.8, marginTop: 2 }}>
        The Thirteen Colonies — 1776
      </div>

      <div style={{ fontSize: 10, opacity: 0.72, marginTop: 10, lineHeight: 1.45 }}>
        Drag to pan &middot; scroll or pinch to zoom
      </div>
    </div>
  )
}
