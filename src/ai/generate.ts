import { Editor, createShapeId } from 'tldraw'
import { toRichText, createBindingId } from '@tldraw/tlschema'

interface GenerateParams {
  editor: Editor
  command: string
  position: { x: number; y: number }
  context: string
  selectedShapeIds: string[]
  onStatus: (status: 'idle' | 'listening' | 'thinking' | 'generating') => void
}

// Use Qwen API (OpenAI-compatible)
const API_BASE = import.meta.env.VITE_API_BASE || 'https://dashscope.aliyuncs.com/compatible-mode/v1'
const API_KEY = import.meta.env.VITE_API_KEY || ''
const MODEL = import.meta.env.VITE_MODEL || 'qwen3.5-plus'

const SYSTEM_PROMPT = `你是 JARVIS Canvas 的 AI 助手。用户在一个无限画布上工作，你需要根据用户指令在画布上生成或修改内容。

你必须返回一个 JSON 对象。有两种操作模式：

## 模式1：创建新内容（没有选中内容时）
{
  "action": "create",
  "shapes": [
    { "type": "card", "title": "标题", "content": "内容", "color": "#58a6ff", "width": 280, "height": 160 }
  ],
  "layout": "vertical"
}

## 模式2：修改已有内容（有选中内容时）
{
  "action": "update",
  "updates": [
    { "id": "选中shape的id", "title": "新标题", "content": "新内容", "color": "#34d399" }
  ],
  "newShapes": [
    { "type": "card", "title": "补充内容", "content": "...", "color": "#a78bfa", "width": 280, "height": 160 }
  ],
  "layout": "vertical"
}
updates 修改已有shape，newShapes 在选中内容旁边新增shape。两者都是可选的。

## Shape 类型
- "card": 信息卡片（矩形），有标题和内容
- "note": 便签（正方形），只有内容文本
- "label": 纯文本标签

## 数据图表
用 card 组合呈现数据，在 content 里用 █ 符号做柱状图。
例如："1月 ████████ 80万\n2月 ██████████ 95万"
增长用绿色#34d399，下降用红色#f87171，普通用蓝色#58a6ff

## 颜色
蓝色#58a6ff、绿色#34d399、紫色#a78bfa、橙色#f59e0b、红色#f87171

## 布局定位
每个 shape 可以指定 row 和 col 来控制在网格中的位置（从0开始）。
不指定时按 layout（vertical/horizontal）自动排列。
当有复杂连线关系（如树形、一对多）时，必须用 row/col 手动定位，避免箭头穿过卡片。

## 连线（箭头）
每个 shape 有 "ref" 字段（如 "A", "B"），用于 connections 引用。
connections 格式：{ "from": "A", "to": "B" }
箭头会自动找最短路径连接两个卡片。

示例 - 线性流程图（横排）：
{
  "action": "create",
  "shapes": [
    { "ref": "A", "type": "card", "title": "需求", "content": "收集需求", "color": "#58a6ff", "width": 200, "height": 100, "row": 0, "col": 0 },
    { "ref": "B", "type": "card", "title": "设计", "content": "UI设计", "color": "#a78bfa", "width": 200, "height": 100, "row": 0, "col": 1 },
    { "ref": "C", "type": "card", "title": "开发", "content": "编码", "color": "#34d399", "width": 200, "height": 100, "row": 0, "col": 2 }
  ],
  "connections": [ { "from": "A", "to": "B" }, { "from": "B", "to": "C" } ]
}

示例 - 树形架构图（一对多，上下排列）：
{
  "action": "create",
  "shapes": [
    { "ref": "GW", "type": "card", "title": "网关", "content": "API Gateway", "color": "#58a6ff", "width": 200, "height": 100, "row": 0, "col": 1 },
    { "ref": "U", "type": "card", "title": "用户服务", "content": "", "color": "#34d399", "width": 200, "height": 100, "row": 1, "col": 0 },
    { "ref": "O", "type": "card", "title": "订单服务", "content": "", "color": "#a78bfa", "width": 200, "height": 100, "row": 1, "col": 1 },
    { "ref": "P", "type": "card", "title": "支付服务", "content": "", "color": "#f59e0b", "width": 200, "height": 100, "row": 1, "col": 2 }
  ],
  "connections": [ { "from": "GW", "to": "U" }, { "from": "GW", "to": "O" }, { "from": "GW", "to": "P" } ]
}
注意：一对多时，父节点的 col 应该在子节点的中间位置。连线较多时一定要用 row/col 定位。

## 注意
- 返回纯 JSON，不要包含 markdown 代码块标记
- 如果用户说"改颜色"、"修改"、"更新"等，使用 update 模式
- 如果用户说"补充"、"再加一个"、"旁边放一个"，用 newShapes
- 如果用户说"总结这些"、"分析这些"，基于选中内容生成新的 newShapes
- 如果用户说"流程图"、"关系图"、"连接"，一定要生成 connections`

export async function generateContent(params: GenerateParams) {
  const { editor, command, position, context, onStatus } = params

  onStatus('thinking')

  let userMessage = `用户指令：${command}\n画布位置：(${Math.round(position.x)}, ${Math.round(position.y)})`
  if (context) {
    userMessage += `\n\n当前选中的内容：\n${context}`
  }

  try {
    const response = await fetch(`${API_BASE}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${API_KEY}`,
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 4096,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userMessage },
        ],
      }),
    })

    if (!response.ok) {
      const errBody = await response.text()
      throw new Error(`API error: ${response.status} ${errBody}`)
    }

    const data = await response.json()
    const text = data.choices?.[0]?.message?.content || ''

    onStatus('generating')

    // Parse AI response - strip markdown code fences if present
    const jsonStr = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim()
    const result = normalizeResult(JSON.parse(jsonStr))

    // Apply AI result to canvas
    if (result.action === 'update') {
      applyUpdates(editor, result, position)
    } else {
      renderShapes(editor, result, position)
    }

  } catch (err) {
    console.error('Generation error:', err)
    // Fallback: create an error note on canvas
    const id = createShapeId()
    editor.createShape({
      id,
      type: 'note',
      x: position.x,
      y: position.y,
      props: {
        richText: toRichText(`AI 生成失败: ${err instanceof Error ? err.message : 'Unknown error'}\n\n指令: ${command}`),
        color: 'red',
        size: 'm',
      },
    })
  }
}

function renderShapes(
  editor: Editor,
  result: { shapes: any[]; connections?: any[]; layout?: string },
  startPosition: { x: number; y: number }
) {
  const shapes = result.shapes || []
  const layout = result.layout || 'vertical'

  let offsetX = 0
  let offsetY = 0
  const gap = 40

  // Check if any shape has row/col for grid positioning
  const hasGridPos = shapes.some((s: any) => s.row !== undefined && s.col !== undefined)

  const shapeConfigs: { id: any; ref?: string; x: number; y: number; w: number; h: number; def: any }[] = []

  for (const shape of shapes) {
    const id = createShapeId()
    const w = shape.width || 280
    const h = shape.height || 160

    let x: number, y: number

    if (hasGridPos && shape.row !== undefined && shape.col !== undefined) {
      // Grid positioning: row/col determine position
      x = startPosition.x + shape.col * (w + gap)
      y = startPosition.y + shape.row * (h + gap)
    } else {
      // Auto layout
      x = startPosition.x + offsetX
      y = startPosition.y + offsetY
      if (layout === 'horizontal') {
        offsetX += w + gap
      } else if (layout === 'grid') {
        offsetX += w + gap
        if ((shapes.indexOf(shape) + 1) % 3 === 0) {
          offsetX = 0
          offsetY += h + gap
        }
      } else {
        offsetY += h + gap
      }
    }

    let def: any = null

    if (shape.type === 'card') {
      def = {
        id, type: 'geo', x, y,
        props: {
          w, h,
          richText: toRichText(`${shape.title || ''}\n\n${shape.content || ''}`),
          color: mapColor(shape.color), fill: 'solid', geo: 'rectangle', size: 'm',
        },
      }
    } else if (shape.type === 'note') {
      def = {
        id, type: 'note', x, y,
        props: {
          richText: toRichText(shape.content || shape.title || ''),
          color: mapColor(shape.color), size: shape.size || 'm',
        },
      }
    } else if (shape.type === 'label') {
      def = {
        id, type: 'text', x, y,
        props: {
          richText: toRichText(shape.content || shape.title || ''),
          color: mapColor(shape.color), size: 'm',
        },
      }
    }

    if (def) {
      shapeConfigs.push({ id, ref: shape.ref, x, y, w, h, def })
    }
  }

  // Build ref -> config mapping
  const refMap: Record<string, typeof shapeConfigs[0]> = {}
  for (const cfg of shapeConfigs) {
    if (cfg.ref) refMap[cfg.ref] = cfg
  }

  // Build arrow shapes + bindings for connections
  const arrowDefs: { shapeDef: any; bindings: any[] }[] = []
  if (result.connections) {
    for (const conn of result.connections) {
      const from = refMap[conn.from]
      const to = refMap[conn.to]
      if (!from || !to) continue

      const fromCx = from.x + from.w / 2
      const fromCy = from.y + from.h / 2
      const toCx = to.x + to.w / 2
      const toCy = to.y + to.h / 2
      const dx = toCx - fromCx
      const dy = toCy - fromCy

      let startX: number, startY: number, endX: number, endY: number

      if (Math.abs(dx) > Math.abs(dy)) {
        if (dx > 0) {
          startX = from.x + from.w; startY = fromCy
          endX = to.x; endY = toCy
        } else {
          startX = from.x; startY = fromCy
          endX = to.x + to.w; endY = toCy
        }
      } else {
        if (dy > 0) {
          startX = fromCx; startY = from.y + from.h
          endX = toCx; endY = to.y
        } else {
          startX = fromCx; startY = from.y
          endX = toCx; endY = to.y + to.h
        }
      }

      const arrowId = createShapeId()

      arrowDefs.push({
        shapeDef: {
          id: arrowId,
          type: 'arrow',
          x: startX,
          y: startY,
          props: {
            color: 'light-blue',
            size: 'm',
            start: { x: 0, y: 0 },
            end: { x: endX - startX, y: endY - startY },
          },
        },
        bindings: [
          {
            id: createBindingId(),
            type: 'arrow',
            fromId: arrowId,
            toId: from.id,
            props: {
              terminal: 'start',
              normalizedAnchor: { x: 0.5, y: 0.5 },
              isExact: false,
              isPrecise: false,
              snap: 'none',
            },
          },
          {
            id: createBindingId(),
            type: 'arrow',
            fromId: arrowId,
            toId: to.id,
            props: {
              terminal: 'end',
              normalizedAnchor: { x: 0.5, y: 0.5 },
              isExact: false,
              isPrecise: false,
              snap: 'none',
            },
          },
        ],
      })
    }
  }

  // Create shapes first
  const shapeDefs = shapeConfigs.map(c => c.def)
  editor.createShapes(shapeDefs)

  // Then create arrows and bind them to shapes
  if (arrowDefs.length > 0) {
    // Step 1: Create arrow shapes
    try {
      editor.createShapes(arrowDefs.map(a => a.shapeDef))
    } catch (err) {
      console.error('[JARVIS] Arrow shape creation failed:', err)
    }

    // Step 2: Create bindings (separate try/catch so arrows survive even if bindings fail)
    try {
      const bindings = arrowDefs.flatMap(a => a.bindings)
      for (const b of bindings) {
        editor.createBinding(b)
      }
    } catch (err) {
      console.error('[JARVIS] Binding creation failed:', err)
    }
  }

  // Select all
  const allIds = [...shapeDefs, ...arrowDefs.map(a => a.shapeDef)].map((d: any) => d.id)
  if (allIds.length > 0) {
    editor.select(...allIds)
  }
}

function applyUpdates(
  editor: Editor,
  result: { updates?: any[]; newShapes?: any[]; layout?: string },
  position: { x: number; y: number }
) {
  // 1. Update existing shapes
  if (result.updates) {
    for (const update of result.updates) {
      const shape = editor.getShape(update.id as any)
      if (!shape) continue

      const props: any = {}
      const newText = update.title && update.content
        ? `${update.title}\n\n${update.content}`
        : update.content || update.title

      if (newText) {
        props.richText = toRichText(newText)
      }
      if (update.color) {
        props.color = mapColor(update.color)
      }

      editor.updateShape({
        id: shape.id,
        type: shape.type,
        props,
      })
    }
  }

  // 2. Add new shapes next to selection
  if (result.newShapes && result.newShapes.length > 0) {
    // Find the right edge of selected shapes to place new ones
    const bounds = editor.getSelectionRotatedScreenBounds()
    let newPosition = position
    if (bounds) {
      const pagePos = editor.screenToPage({ x: bounds.maxX + 30, y: bounds.y })
      newPosition = { x: pagePos.x, y: pagePos.y }
    }

    renderShapes(editor, { shapes: result.newShapes, layout: result.layout }, newPosition)
  }
}

// Normalize AI response to handle format variations
function normalizeResult(raw: any): any {
  const result = { ...raw }

  // Ensure action field
  if (!result.action) {
    result.action = result.updates ? 'update' : 'create'
  }

  // Normalize shapes - map various type names to our supported types
  const normalizeShapes = (shapes: any[]) =>
    shapes.map((s: any) => {
      // Map type aliases
      const typeMap: Record<string, string> = {
        rectangle: 'card',
        rect: 'card',
        box: 'card',
        text: 'label',
        sticky: 'note',
      }
      const type = typeMap[s.type] || s.type || 'card'

      // Map text/content field names
      const title = s.title || ''
      const content = s.content || s.text || s.description || ''

      return { ...s, type, title, content }
    })

  if (result.shapes) {
    result.shapes = normalizeShapes(result.shapes)
  }
  if (result.newShapes) {
    result.newShapes = normalizeShapes(result.newShapes)
  }

  return result
}

function mapColor(hexColor?: string): string {
  if (!hexColor) return 'light-blue'
  const colorMap: Record<string, string> = {
    '#58a6ff': 'light-blue',
    '#34d399': 'light-green',
    '#a78bfa': 'light-violet',
    '#f59e0b': 'yellow',
    '#f87171': 'light-red',
    '#60a5fa': 'blue',
    '#e0e6f0': 'grey',
  }
  return colorMap[hexColor] || 'light-blue'
}

