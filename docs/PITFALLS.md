# JARVIS Canvas PoC 踩坑记录

日期：2026-03-26

---

## 1. tldraw v4 richText 替代 text

**问题**：创建 `note`、`geo`、`text` 等 shape 时使用 `props.text` 报错：
```
ValidationError: At shape(type = note).props.text: Unexpected property
```

**原因**：tldraw v4（4.5.3）中所有文本属性从 `text: string` 迁移为 `richText: TLRichText` 格式。这是一个 breaking change。

**解决**：
```ts
// ❌ 旧写法（v3 及之前）
props: { text: "hello" }

// ✅ 新写法（v4）
import { toRichText } from '@tldraw/tlschema'
props: { richText: toRichText("hello") }
```

**注意**：`toRichText` 从 `@tldraw/tlschema` 导入，不是从 `tldraw` 主包。

---

## 2. AI 返回格式不可控，需要容错层

**问题**：System Prompt 要求 AI 返回 `type: "card"`，但 AI 经常返回 `type: "rectangle"`、`type: "rect"` 等变体。还会缺少 `action` 字段。

**解决**：添加 `normalizeResult()` 函数做格式标准化：
```ts
const typeMap = { rectangle: 'card', rect: 'card', box: 'card', text: 'label', sticky: 'note' }
```
同时自动推断 `action` 字段：有 `updates` 则为 `update`，否则为 `create`。

**教训**：不要信任 LLM 会严格遵守 JSON Schema，永远加容错层。

---

## 3. 双击已有 shape 被 tldraw 拦截

**问题**：计划用"双击已有 shape"触发 AI 迭代输入框，但 tldraw 会拦截双击事件，进入文本编辑模式。

**尝试过的方案**：
- ❌ 双击 shape 触发 → 被 tldraw 拦截，进入编辑模式
- ❌ `/` 键触发 → 被 tldraw 拦截
- ❌ 空格键触发 → 被 tldraw 拦截

**最终方案**：选中 shape 后显示浮动 AI 按钮（`AiButton` 组件），点击按钮唤起输入框。通过 `editor.on('change', ...)` 监听选中状态变化来显示/隐藏按钮。

**教训**：tldraw 有自己的键盘和鼠标事件系统，不要试图和它抢事件。改用 UI 覆盖层（浮动按钮）更可靠。

---

## 4. Arrow 创建后不可见

**问题**：用 `editor.createShape({ type: 'arrow' })` 创建箭头，日志显示成功但画布上看不到。

**排查过程**：
1. 先在 `onMount` 中硬编码测试 → 用 `editor.createShapes([...])` 批量创建，箭头可见
2. 在 AI 生成流程中逐个 `editor.createShape()` 创建 → 箭头不可见

**根因**：shapes 和 arrows 分开用 `editor.createShape()` 逐个创建时，可能存在时序问题或事务问题。

**解决**：
```ts
// ❌ 逐个创建
for (const shape of shapes) { editor.createShape(shape) }
for (const arrow of arrows) { editor.createShape(arrow) }

// ✅ 批量创建
editor.createShapes(shapeDefs)  // 先创建所有 shape
editor.createShapes(arrowDefs)  // 再创建所有 arrow
```

**教训**：tldraw 的 `createShapes()` 批量创建比 `createShape()` 逐个创建更可靠。优先使用批量 API。

---

## 5. Arrow binding 必须分步创建

**问题**：希望箭头绑定到 shape 上（拖动 shape 时箭头跟随），但 binding 和 arrow 一起创建会失败。

**解决**：三步走，每步独立 try/catch：
```ts
// Step 1: 创建所有 shape
editor.createShapes(shapeDefs)

// Step 2: 创建所有 arrow（需要 shape 已存在才能计算坐标）
editor.createShapes(arrowShapeDefs)

// Step 3: 创建 binding 绑定 arrow 到 shape（需要 arrow 和 shape 都已存在）
for (const b of bindings) {
  editor.createBinding(b)
}
```

**关键**：binding 必须在 arrow 和 target shape 都已经存在之后才能创建。且 binding 创建失败不应影响 arrow 的显示。

**Arrow Binding 所需参数**：
```ts
{
  id: createBindingId(),
  type: 'arrow',
  fromId: arrowShapeId,   // 箭头的 shape id
  toId: targetShapeId,     // 目标 shape id
  props: {
    terminal: 'start' | 'end',
    normalizedAnchor: { x: 0.5, y: 0.5 },
    isExact: false,
    isPrecise: false,
    snap: 'none',
  }
}
```

---

## 6. 箭头穿越卡片问题

**问题**：树形架构图（如网关→多个服务）中，箭头会穿过中间的卡片。

**原因**：初版只支持线性布局（horizontal/vertical），所有卡片排成一行，但箭头需要从第一个卡片连到最后一个卡片，就会穿过中间的。

**解决**：
1. 在 System Prompt 中增加 `row/col` 网格定位支持
2. AI 遇到树形结构时用 `row/col` 手动布局（父节点在上，子节点在下）
3. 箭头连接点根据两个 shape 的相对位置自动选择最佳边（上/下/左/右）

```ts
// 智能选择连接边
if (Math.abs(dx) > Math.abs(dy)) {
  // 水平方向：从右边连到左边
} else {
  // 垂直方向：从底部连到顶部
}
```

**教训**：图形布局问题不能只靠代码解决，需要 AI 和代码配合——AI 负责语义层面的布局决策（谁在上谁在下），代码负责精确坐标计算。

---

## 7. MiniMax API 余额不足的处理

**问题**：OpenClaw 配置的 MiniMax API 返回 `insufficient balance (1008)`。

**解决**：换成通义千问 Qwen 3.5 Plus（OpenAI 兼容格式）。

**注意**：切换 API 时需要同时改：
- API endpoint（Anthropic 格式 vs OpenAI 格式）
- 请求头（`x-api-key` vs `Authorization: Bearer`）
- 请求体（`system` 字段 vs `messages[0].role: "system"`）
- 响应解析（`data.content[0].text` vs `data.choices[0].message.content`）

---

## 8. Vite 项目中 tldraw 的导入

**正确的导入方式**：
```ts
// 主要 API 从 tldraw 导入
import { Tldraw, Editor, createShapeId } from 'tldraw'
import 'tldraw/tldraw.css'  // 必须导入样式

// schema 相关工具从 @tldraw/tlschema 导入
import { toRichText, createBindingId } from '@tldraw/tlschema'
```

安装时 `tldraw` 和 `@tldraw/tldraw` 都会安装，但只需要 `import` 其中一个。

---

## 总结

tldraw v4 是一个强大但 API 变化较大的版本。关键心得：
1. **文本用 richText** — 所有 shape 的文本属性都迁移到了 richText
2. **批量 API 更可靠** — `createShapes()` 优于 `createShape()`
3. **Binding 分步创建** — shape → arrow → binding 三步走
4. **不要抢 tldraw 事件** — 用 UI 覆盖层代替键盘/鼠标事件拦截
5. **AI 输出需要容错** — LLM 不会严格遵守 JSON Schema
6. **布局需要 AI 配合** — 复杂图形的空间布局靠 AI 指定 row/col
