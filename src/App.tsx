import { Tldraw, Editor } from 'tldraw'
import 'tldraw/tldraw.css'
import { useState, useCallback, useRef } from 'react'
import { CommandBar } from './components/CommandBar'
import { StatusBar } from './components/StatusBar'
import { AiButton } from './components/AiButton'
import { generateContent } from './ai/generate'
import './App.css'

export default function App() {
  const editorRef = useRef<Editor | null>(null)
  const [aiStatus, setAiStatus] = useState<'idle' | 'listening' | 'thinking' | 'generating'>('idle')
  const [showCommand, setShowCommand] = useState(false)
  const [commandPosition, setCommandPosition] = useState({ x: 0, y: 0 })
  const [selectedShapeIds, setSelectedShapeIds] = useState<string[]>([])
  // Floating AI button state
  const [aiButtonPos, setAiButtonPos] = useState<{ x: number; y: number } | null>(null)

  const handleMount = useCallback((editor: Editor) => {
    editorRef.current = editor
    editor.user.updateUserPreferences({ colorScheme: 'dark' })


    // Track selection changes to show/hide AI button
    const updateAiButton = () => {
      const ids = editor.getSelectedShapeIds()
      if (ids.length > 0 && !showCommand) {
        const bounds = editor.getSelectionRotatedScreenBounds()
        if (bounds) {
          setAiButtonPos({ x: bounds.midX, y: bounds.maxY + 8 })
          setSelectedShapeIds([...ids])
        }
      } else {
        setAiButtonPos(null)
      }
    }

    editor.on('change', updateAiButton)

    // Double-click on empty canvas to create new content
    editor.on('event', (event) => {
      if (event.name === 'double_click' && event.target === 'canvas') {
        // tldraw creates a text shape on double-click, undo it
        setTimeout(() => {
          editor.undo()
          editor.selectNone()

          const { currentScreenPoint } = editor.inputs
          const viewportCenter = editor.getViewportScreenCenter()
          setSelectedShapeIds([])
          setCommandPosition({
            x: currentScreenPoint.x || viewportCenter.x,
            y: currentScreenPoint.y || viewportCenter.y,
          })
          setAiButtonPos(null)
          setShowCommand(true)
        }, 50)
      }
    })
  }, [showCommand])

  const openCommandForSelection = useCallback(() => {
    const editor = editorRef.current
    if (!editor) return
    const ids = editor.getSelectedShapeIds()
    if (ids.length === 0) return

    setSelectedShapeIds([...ids])
    const bounds = editor.getSelectionRotatedScreenBounds()
    if (bounds) {
      setCommandPosition({ x: bounds.midX, y: bounds.maxY + 12 })
    }
    setAiButtonPos(null)
    setShowCommand(true)
  }, [])

  const handleCommand = useCallback(async (command: string) => {
    const editor = editorRef.current
    if (!editor) return

    setShowCommand(false)
    setAiStatus('thinking')

    try {
      const pagePoint = editor.screenToPage(commandPosition)

      let context = ''
      if (selectedShapeIds.length > 0) {
        const shapes = selectedShapeIds
          .map(id => editor.getShape(id))
          .filter(Boolean)
        context = JSON.stringify(shapes.map(s => {
          const props = s!.props as any
          const text = props?.richText?.content
            ?.map((node: any) => node.content?.map((c: any) => c.text).join('') || '')
            .join('\n') || ''
          return {
            shapeType: s!.type,
            id: s!.id,
            text,
            color: props?.color,
          }
        }), null, 2)
      }

      setAiStatus('generating')
      await generateContent({
        editor,
        command,
        position: { x: pagePoint.x, y: pagePoint.y },
        context,
        selectedShapeIds,
        onStatus: setAiStatus,
      })
    } catch (err) {
      console.error('AI generation failed:', err)
    } finally {
      setAiStatus('idle')
      setSelectedShapeIds([])
    }
  }, [commandPosition, selectedShapeIds])

  return (
    <div className="app">
      <StatusBar status={aiStatus} />
      <div className="canvas-container">
        <Tldraw persistenceKey="jarvis-canvas" onMount={handleMount} />
      </div>
      {aiButtonPos && !showCommand && aiStatus === 'idle' && (
        <AiButton position={aiButtonPos} onClick={openCommandForSelection} />
      )}
      {showCommand && (
        <CommandBar
          position={commandPosition}
          selectionCount={selectedShapeIds.length}
          onSubmit={handleCommand}
          onClose={() => { setShowCommand(false); setAiButtonPos(null) }}
        />
      )}
      <div className="hint-bar">
        <span className="hint">双击空白处创建 · 选中内容后点击 <kbd>AI</kbd> 按钮迭代修改</span>
      </div>
    </div>
  )
}
