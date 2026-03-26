interface AiButtonProps {
  position: { x: number; y: number }
  onClick: () => void
}

export function AiButton({ position, onClick }: AiButtonProps) {
  return (
    <>
      <button
        className="ai-float-btn"
        style={{
          position: 'fixed',
          left: position.x - 24,
          top: position.y,
          zIndex: 9999,
        }}
        onClick={(e) => {
          e.stopPropagation()
          onClick()
        }}
      >
        AI
      </button>
      <style>{`
        .ai-float-btn {
          width: 48px;
          height: 28px;
          border-radius: 14px;
          border: 1px solid rgba(88, 166, 255, 0.5);
          background: rgba(88, 166, 255, 0.15);
          color: #58a6ff;
          font-size: 12px;
          font-weight: 700;
          letter-spacing: 1px;
          cursor: pointer;
          backdrop-filter: blur(8px);
          box-shadow: 0 0 12px rgba(88, 166, 255, 0.2);
          animation: aiBtnAppear 0.15s ease-out;
          transition: all 0.15s;
        }
        .ai-float-btn:hover {
          background: rgba(88, 166, 255, 0.3);
          box-shadow: 0 0 20px rgba(88, 166, 255, 0.4);
          transform: scale(1.05);
        }
        @keyframes aiBtnAppear {
          from { opacity: 0; transform: translateY(-4px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </>
  )
}
