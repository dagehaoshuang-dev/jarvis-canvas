import { useState, useRef, useEffect } from 'react'

interface CommandBarProps {
  position: { x: number; y: number }
  selectionCount: number
  onSubmit: (command: string) => void
  onClose: () => void
}

export function CommandBar({ position, selectionCount, onSubmit, onClose }: CommandBarProps) {
  const [value, setValue] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleEsc)
    return () => document.removeEventListener('keydown', handleEsc)
  }, [onClose])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (value.trim()) {
      onSubmit(value.trim())
      setValue('')
    }
  }

  // Clamp position within viewport
  const style: React.CSSProperties = {
    position: 'fixed',
    left: Math.min(Math.max(position.x - 200, 16), window.innerWidth - 416),
    top: Math.min(Math.max(position.y, 16), window.innerHeight - 80),
    zIndex: 10000,
  }

  return (
    <>
      <div className="command-overlay" onClick={onClose} />
      <div className="command-bar" style={style}>
        <form onSubmit={handleSubmit}>
          <div className="command-icon">
            {selectionCount > 0 ? '✏️' : '✨'}
          </div>
          <input
            ref={inputRef}
            type="text"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={
              selectionCount > 1
                ? `对选中的 ${selectionCount} 个内容说点什么...`
                : selectionCount === 1
                ? '对选中内容说点什么...'
                : '在这里生成什么...'
            }
            className="command-input"
          />
          <button type="submit" className="command-submit" disabled={!value.trim()}>
            ↵
          </button>
        </form>
      </div>
      <style>{`
        .command-overlay {
          position: fixed;
          inset: 0;
          z-index: 9999;
        }
        .command-bar {
          width: 400px;
          background: rgba(26, 29, 39, 0.95);
          backdrop-filter: blur(20px);
          border: 1px solid rgba(88, 166, 255, 0.3);
          border-radius: 12px;
          padding: 4px;
          box-shadow: 0 0 30px rgba(88, 166, 255, 0.1), 0 8px 32px rgba(0, 0, 0, 0.5);
          animation: commandAppear 0.15s ease-out;
        }
        @keyframes commandAppear {
          from { opacity: 0; transform: translateY(8px) scale(0.96); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        .command-bar form {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 8px 12px;
        }
        .command-icon {
          font-size: 16px;
          flex-shrink: 0;
        }
        .command-input {
          flex: 1;
          background: none;
          border: none;
          outline: none;
          color: #e0e6f0;
          font-size: 14px;
          font-family: inherit;
        }
        .command-input::placeholder {
          color: rgba(255, 255, 255, 0.3);
        }
        .command-submit {
          flex-shrink: 0;
          width: 28px;
          height: 28px;
          border-radius: 6px;
          border: 1px solid rgba(88, 166, 255, 0.3);
          background: rgba(88, 166, 255, 0.1);
          color: #58a6ff;
          font-size: 14px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .command-submit:disabled {
          opacity: 0.3;
          cursor: default;
        }
        .command-submit:hover:not(:disabled) {
          background: rgba(88, 166, 255, 0.2);
        }
      `}</style>
    </>
  )
}
