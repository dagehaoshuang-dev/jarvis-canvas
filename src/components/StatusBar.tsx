interface StatusBarProps {
  status: 'idle' | 'listening' | 'thinking' | 'generating'
}

const STATUS_CONFIG = {
  idle: { label: '就绪', color: '#34d399', glow: false },
  listening: { label: '监听中', color: '#60a5fa', glow: true },
  thinking: { label: '思考中', color: '#f59e0b', glow: true },
  generating: { label: '生成中', color: '#a78bfa', glow: true },
}

export function StatusBar({ status }: StatusBarProps) {
  const config = STATUS_CONFIG[status]

  return (
    <>
      <div className="status-bar">
        <div className="status-left">
          <span className="status-logo">JARVIS</span>
          <span className="status-version">Canvas PoC</span>
        </div>
        <div className="status-center">
          <span
            className={`status-dot ${config.glow ? 'glow' : ''}`}
            style={{ background: config.color, boxShadow: config.glow ? `0 0 8px ${config.color}` : 'none' }}
          />
          <span className="status-label">{config.label}</span>
        </div>
        <div className="status-right">
          <span className="status-model">Qwen 3.5 Plus</span>
        </div>
      </div>
      <style>{`
        .status-bar {
          height: 40px;
          background: rgba(13, 17, 23, 0.95);
          border-bottom: 1px solid rgba(255, 255, 255, 0.06);
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0 16px;
          z-index: 1000;
          flex-shrink: 0;
        }
        .status-left, .status-right {
          display: flex;
          align-items: center;
          gap: 8px;
          min-width: 160px;
        }
        .status-right {
          justify-content: flex-end;
        }
        .status-center {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .status-logo {
          font-size: 14px;
          font-weight: 700;
          color: #58a6ff;
          letter-spacing: 2px;
        }
        .status-version {
          font-size: 11px;
          color: rgba(255, 255, 255, 0.3);
        }
        .status-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          transition: all 0.3s;
        }
        .status-dot.glow {
          animation: pulse 1.5s ease-in-out infinite;
        }
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
        .status-label {
          font-size: 12px;
          color: rgba(255, 255, 255, 0.6);
        }
        .status-model {
          font-size: 11px;
          color: rgba(255, 255, 255, 0.25);
          font-family: ui-monospace, monospace;
        }
      `}</style>
    </>
  )
}
