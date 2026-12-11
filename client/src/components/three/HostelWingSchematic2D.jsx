import { resolveWingRooms } from '@/lib/demoData';

const LIGHT_COLORS = {
  available: { fill: '#DFEBE5', stroke: '#114B38', tag: 'OPEN' },
  soft_locked: { fill: '#FEF3DC', stroke: '#9A5B06', tag: 'LOCK' },
  assigned: { fill: '#E7DEC9', stroke: '#5C6760', tag: 'FULL' },
  yours: { fill: '#EDE4FF', stroke: '#6D28D9', tag: 'YOURS' },
  blocked: { fill: '#FDE8E8', stroke: '#B42318', tag: 'MAINT' },
};

const DARK_COLORS = {
  available: { fill: '#102B20', stroke: '#34D399', tag: 'OPEN' },
  soft_locked: { fill: '#2D2210', stroke: '#F3B753', tag: 'LOCK' },
  assigned: { fill: '#1B222A', stroke: '#9BA5B2', tag: 'FULL' },
  yours: { fill: '#281845', stroke: '#C084FC', tag: 'YOURS' },
  blocked: { fill: '#31161A', stroke: '#F97A7A', tag: 'MAINT' },
};

export default function HostelWingSchematic2D({
  wing,
  selectedRoom,
  activeFloor = 'all',
  onSelectFloor,
  onSelectRoom,
  darkStage = true,
  showFloorControls = false,
}) {
  const rooms = resolveWingRooms(wing);
  const floorList = [...(wing?.floors?.length ? wing.floors : [1, 2, 3])].sort((a, b) => b - a);
  const rowHeight = 50;
  const svgHeight = 36 + floorList.length * rowHeight;
  const paletteMap = darkStage ? DARK_COLORS : LIGHT_COLORS;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      {showFloorControls && onSelectFloor && (
        <div
          style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }}
          role="group"
          aria-label="Filter schematic floor"
        >
          <span
            className="od-mono"
            style={{
              fontSize: '10px',
              color: darkStage ? 'var(--text-inverse-muted)' : 'var(--text-secondary)',
              letterSpacing: '0.06em',
            }}
          >
            FLOOR
          </span>
          <button
            type="button"
            onClick={() => onSelectFloor('all')}
            className={`od-btn od-btn--xs ${activeFloor === 'all' ? 'od-btn--gold' : 'od-btn--secondary'}`}
          >
            All
          </button>
          {[...floorList].reverse().map((fl) => (
            <button
              key={fl}
              type="button"
              onClick={() => onSelectFloor(fl)}
              className={`od-btn od-btn--xs ${Number(activeFloor) === Number(fl) ? 'od-btn--gold' : 'od-btn--secondary'}`}
            >
              <span className="od-mono">F{fl}</span>
            </button>
          ))}
        </div>
      )}

      <div
        style={{
          backgroundColor: darkStage ? 'var(--bg-stage)' : 'var(--bg-canvas)',
          border: `1px solid ${darkStage ? 'var(--border-dark-hairline)' : 'var(--border-hairline)'}`,
          borderRadius: 'var(--radius-md)',
          padding: 'var(--space-3)',
        }}
      >
        <svg
          viewBox={`0 0 360 ${svgHeight}`}
          style={{ width: '100%', height: 'auto', display: 'block' }}
          role="img"
          aria-label={`2D architectural elevation for ${wing.name}`}
        >
          <rect
            x="6"
            y="6"
            width="348"
            height={svgHeight - 12}
            rx="6"
            fill={darkStage ? '#13181E' : '#FBF8F2'}
            stroke={darkStage ? '#232B35' : '#BFB094'}
            strokeWidth="1.2"
          />
          {/* Electric Purple Cornice Line */}
          <line
            x1="14"
            y1="10"
            x2="346"
            y2="10"
            stroke={darkStage ? '#A855F7' : '#6D28D9'}
            strokeWidth="1.5"
          />

          {floorList.map((floorNum, idx) => {
            const y = 20 + idx * rowHeight;
            const floorRooms = rooms.filter((r) => r.floor === floorNum);
            const cellWidth = floorRooms.length > 0 ? Math.floor(266 / floorRooms.length) - 8 : 78;
            const isDimmed = activeFloor !== 'all' && Number(activeFloor) !== floorNum;

            return (
              <g key={floorNum} opacity={isDimmed ? 0.3 : 1}>
                <text
                  x="18"
                  y={y + 23}
                  fontSize="9"
                  fontWeight="700"
                  fill={darkStage ? '#C084FC' : '#3D4A43'}
                  fontFamily="monospace"
                >
                  FL {floorNum}
                </text>
                <line
                  x1="54"
                  y1={y + rowHeight - 6}
                  x2="342"
                  y2={y + rowHeight - 6}
                  stroke={darkStage ? '#232B35' : '#D8CCB5'}
                  strokeWidth="1"
                />
                {floorRooms.map((room, rIdx) => {
                  const x = 58 + rIdx * (cellWidth + 8);
                  const palette = paletteMap[room.state] ?? paletteMap.available;
                  const isSelected = selectedRoom === room.id;

                  return (
                    <g
                      key={room.id}
                      onClick={() => onSelectRoom?.(room)}
                      style={{ cursor: onSelectRoom ? 'pointer' : 'default' }}
                    >
                      <rect
                        x={x}
                        y={y + 2}
                        width={cellWidth}
                        height={rowHeight - 12}
                        rx="4"
                        fill={palette.fill}
                        stroke={isSelected ? (darkStage ? '#A855F7' : '#6D28D9') : palette.stroke}
                        strokeWidth={isSelected ? '2' : '1.1'}
                      />
                      <text
                        x={x + 8}
                        y={y + 18}
                        fontSize="10"
                        fontWeight="700"
                        fill={darkStage ? '#F5F0E6' : '#0D1612'}
                        fontFamily="monospace"
                      >
                        {room.id}
                      </text>
                      <text
                        x={x + 8}
                        y={y + 31}
                        fontSize="7.5"
                        fontWeight="600"
                        fill={palette.stroke}
                        fontFamily="sans-serif"
                      >
                        {palette.tag}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
