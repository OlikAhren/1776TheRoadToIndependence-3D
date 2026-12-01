import React, { useState } from 'react'
import { useGameStore } from '../store/GameStore'
import grandUnionFlag from '../data/grandUnionFlag.json'
import type { Colony } from '../types/game'

// Display order for the colony grid: left to right, top to bottom.
const COLONY_DISPLAY_ORDER = [
  'New Hampshire', 'Massachusetts', 'New York', 'Rhode Island', 'Connecticut',
  'Pennsylvania', 'New Jersey', 'Maryland', 'Delaware', 'Virginia',
  'North Carolina', 'South Carolina', 'Georgia'
]

// Single source of truth for the map panel height (the delegate panel matches it).
export const COLONY_MAP_HEIGHT = 880

// The US flag drawn as inline SVG. The 🇺🇸 emoji is two Regional Indicator code points,
// which only render as a flag on systems with a flag-emoji font (Windows and older Android
// show the letters "US" instead), so the popup uses a drawn flag instead.
// A five-pointed star, as SVG polygon points, centred on (cx, cy).
const starPoints = (cx: number, cy: number, r: number): string => {
  const pts: string[] = []
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? r : r * 0.382
    const angle = (Math.PI / 5) * i - Math.PI / 2
    pts.push(`${(cx + radius * Math.cos(angle)).toFixed(3)},${(cy + radius * Math.sin(angle)).toFixed(3)}`)
  }
  return pts.join(' ')
}

const AmericanFlag: React.FC<{ size?: number }> = ({ size = 26 }) => {
  const stripe = 10 / 13
  const redOffsets = [0, 2, 4, 6, 8, 10, 12].map(i => i * stripe)
  // The canton covers the top seven stripes and two-fifths of the flag's width.
  const cantonWidth = 7.6
  const cantonHeight = 10 * (7 / 13)
  // Fifty stars in nine rows, alternating six and five.
  const stars: { x: number; y: number }[] = []
  for (let row = 0; row < 9; row++) {
    const count = row % 2 === 0 ? 6 : 5
    const rowY = cantonHeight * ((row + 0.5) / 9)
    for (let col = 0; col < count; col++) {
      const x = cantonWidth * ((col + 0.5) / count)
      stars.push({ x, y: rowY })
    }
  }
  return (
    <svg
      width={size}
      height={(size * 10) / 19}
      viewBox="0 0 19 10"
      role="img"
      aria-label="United States flag"
      style={{ display: 'inline-block', verticalAlign: 'middle', marginRight: '6px' }}
    >
      <rect x="0" y="0" width="19" height="10" fill="#FFFFFF" />
      {redOffsets.map((y, i) => (
        <rect key={i} x="0" y={y} width="19" height={stripe} fill="#B22234" />
      ))}
      <rect x="0" y="0" width={cantonWidth} height={cantonHeight} fill="#3C3B6E" />
      {stars.map((s, i) => (
        <polygon key={i} points={starPoints(s.x, s.y, 0.22)} fill="#FFFFFF" />
      ))}
    </svg>
  )
}

const ColonyMap: React.FC = () => {
  const { colonies, selectedColonyId, selectColony, delegates } = useGameStore()
  const [hoveredColony, setHoveredColony] = useState<string | null>(null)
  // Clicking the thirteen-colonies artwork opens the Grand Union Flag history popup.
  const [showFlagInfo, setShowFlagInfo] = useState(false)
  
  // Calculate colony voting status (fraction of delegates at 100% support)
  const getColonyVotingStatus = (colonyName: string): { percentage: number; status: 'red' | 'orange' | 'green'; hundredPercentDelegates: number; totalDelegates: number } => {
    if (!delegates || delegates.length === 0) return { percentage: 0, status: 'red', hundredPercentDelegates: 0, totalDelegates: 0 }
    const colonyDelegates = delegates.filter(d => d.colony === colonyName)
    if (colonyDelegates.length === 0) return { percentage: 0, status: 'red', hundredPercentDelegates: 0, totalDelegates: 0 }
    
    // Count delegates with 100% support
    const hundredPercentDelegates = colonyDelegates.filter(d => d.supportLevel >= 100).length
    const totalDelegates = colonyDelegates.length
    const percentage = Math.round((hundredPercentDelegates / totalDelegates) * 100)
    
    // Determine status based on percentage
    let status: 'red' | 'orange' | 'green' = 'red'
    if (percentage >= 51) {
      status = 'green'
    } else if (percentage >= 25) {
      status = 'orange'
    }
    
    return { percentage, status, hundredPercentDelegates, totalDelegates }
  }
  
  // Get colony voting color based on voting status
  const getColonyVotingColor = (colonyName: string): string => {
    const { status } = getColonyVotingStatus(colonyName)
    switch(status) {
      case 'green': return '#2E7D32'
      case 'orange': return '#FA8010'
      case 'red': return '#EF5350'
      default: return '#EF5350'
    }
  }

  // Sort colonies alphabetically
  const sortedColonies = [...colonies].sort((a, b) => {
    const ai = COLONY_DISPLAY_ORDER.indexOf(a.name)
    const bi = COLONY_DISPLAY_ORDER.indexOf(b.name)
    return (ai === -1 ? COLONY_DISPLAY_ORDER.length : ai) - (bi === -1 ? COLONY_DISPLAY_ORDER.length : bi)
  })

  return (
    <div className="colony-map" style={{ 
      position: 'relative', 
      width: '100%', 
      height: `${COLONY_MAP_HEIGHT}px`,
      background: '#FFF8DC',
      borderRadius: '16px',
      overflow: 'hidden',
      border: '3px solid #1A237E',
      boxShadow: '0 8px 32px rgba(0,0,0,0.15)',
      fontFamily: '"Georgia", serif',
      padding: '10px 18px 24px 18px',
      display: 'flex',
      flexDirection: 'column'
    }}>
      
      {/* Map Title - centered at top */}
      <div style={{
        textAlign: 'center',
        marginBottom: '12px',
        flexShrink: 0
      }}>
        <h2 style={{ margin: 0, fontSize: '26px', fontWeight: 'bold', color: '#2C1B18' }}>
          🗺️ The Thirteen Colonies - 1776
        </h2>
        <p style={{ fontSize: '12px', fontStyle: 'italic', opacity: 0.7, color: '#666', margin: '0' }}>
          Click on a Colony to view delegates
        </p>
      </div>

      {/* Grid of colony info boxes - takes up remaining space */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(5, 1fr)',
        gridTemplateRows: 'repeat(3, auto)', // 13 colonies: 5 across, 3 rows down
        gap: '16px',
        alignContent: 'start',
        flexShrink: 0
      }}>
        {sortedColonies.map((colony: Colony) => {
          const isSelected = selectedColonyId === colony.id
          const isHovered = hoveredColony === colony.id
          const { hundredPercentDelegates, totalDelegates } = getColonyVotingStatus(colony.name)
          const bgColor = getColonyVotingColor(colony.name)
          
          const mouseEnter = () => setHoveredColony(colony.id)
          const mouseLeave = () => setHoveredColony(null)
          const handleClick = () => selectColony(colony.id)
          
          return (
            <div
              key={colony.id}
              onClick={handleClick}
              onMouseEnter={mouseEnter}
              onMouseLeave={mouseLeave}
              style={{
                cursor: 'pointer',
                background: bgColor,
                borderRadius: '10px',
                padding: '6px 7px',
                boxShadow: isSelected 
                  ? `0 0 16px ${bgColor}, 0 6px 18px rgba(0,0,0,0.3)`
                  : `0 4px 10px rgba(0,0,0,0.2)`,
                border: `2px solid ${isSelected ? '#FFD700' : '#2C1B18'}`,
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
                transition: 'all 0.3s ease',
                transform: (isHovered || isSelected) ? 'translateY(-3px)' : 'translateY(0)',
                zIndex: (isHovered || isSelected) ? 5 : 1
              }}
            >
              {/* Colony name header */}
              <div style={{ borderBottom: '2px solid rgba(0,0,0,0.15)', paddingBottom: '3px', flexShrink: 0 }}>
                <h3 style={{ margin: 0, fontSize: '13px', fontWeight: 'bold', color: '#2C1B18', lineHeight: 1.15 }}>
                  {colony.name}
                </h3>
              </div>
              
              {/* Delegate count */}
              <div style={{ flexShrink: 0 }}>
                <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#2C1B18', whiteSpace: 'nowrap' }}>
                  👥 {colony.delegateIds.length} Delegates
                </span>
              </div>
              
              {/* Support level - shows fraction of delegates at 100% */}
              <div style={{ flexShrink: 0 }}>
                <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#2C1B18', whiteSpace: 'nowrap' }}>
                  📊 Support: {hundredPercentDelegates}/{totalDelegates}
                </span>
              </div>
              
              {/* Postal Subsidies */}
              <div style={{ flexShrink: 0 }}>
                <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#2C1B18', whiteSpace: 'nowrap' }}>
                  💰 Subsidy: ${colony.postalSubsidies}
                </span>
              </div>
              
              {/* Postal Riders */}
              <div style={{ flexShrink: 0 }}>
                <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#2C1B18', whiteSpace: 'nowrap' }}>
                  🐎 Riders: {colony.postalRiders}
                </span>
              </div>
</div>
          )
        })}
      </div>

      {/* Original Thirteen Colonies map */}
      <div style={{
        flex: 1,
        minHeight: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: '14px',
        paddingTop: '4px'
      }}>
        <img
          src={`${import.meta.env.BASE_URL}original-thirteen-colonies.png`}
          alt="Map of the original thirteen colonies"
          title="The Original Thirteen Colonies — click to learn about the Grand Union Flag"
          onClick={() => setShowFlagInfo(true)}
          style={{
            maxWidth: '100%',
            maxHeight: '100%',
            objectFit: 'contain',
            display: 'block',
            cursor: 'pointer'
          }}
        />
      </div>

      {showFlagInfo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="The Grand Union Flag"
          style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', backgroundColor: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
        >
          <div style={{ fontFamily: 'Georgia, serif', backgroundColor: '#FFF8E7', color: '#2C1B18', border: '3px solid #2C1B18', borderRadius: '10px', padding: '24px 28px', maxWidth: '760px', width: '92%', maxHeight: '92vh', overflowY: 'auto', textAlign: 'left' }}>
            <h2 style={{ margin: '0 0 12px 0', textAlign: 'center', fontSize: '21px' }}>
              <AmericanFlag size={26} />
              {grandUnionFlag.title}
            </h2>
            <p style={{ fontSize: '13px', lineHeight: 1.5, margin: '0 0 12px 0' }}>{grandUnionFlag.intro}</p>
            {grandUnionFlag.sections.map((section: { heading: string; bullets: string[] }) => (
              <div key={section.heading} style={{ marginBottom: '10px' }}>
                <h3 style={{ margin: '0 0 6px 0', fontSize: '14px', color: '#6B4E0A' }}>{section.heading}</h3>
                <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '13px', lineHeight: 1.45 }}>
                  {section.bullets.map((bullet: string) => (
                    <li key={bullet.slice(0, 40)} style={{ marginBottom: '5px' }}>{bullet}</li>
                  ))}
                </ul>
              </div>
            ))}
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: '6px' }}>
              <button
                onClick={() => setShowFlagInfo(false)}
                style={{ fontFamily: 'Georgia, serif', fontSize: '14px', fontWeight: 'bold', color: '#FFFFFF', backgroundColor: '#2C1B18', border: 'none', borderRadius: '6px', padding: '8px 16px', cursor: 'pointer' }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default ColonyMap