import { createSignal, type JSX } from "solid-js"

const MIN_WIDTH = 180
const MAX_WIDTH = 600
/** The room the diffs keep beside the column, however wide it was dragged. */
const MIN_DIFFS_WIDTH = 280

/**
 * The column at the panel's right, resized by dragging its left edge. It takes the width it is given and no more: long
 * text in it is cut.
 */
export function SideColumn(props: {
  /** The width the user chose; drawn smaller while the panel has no room for it. */
  width: number
  panelWidth: number
  /** The column lies over the diffs, so it keeps no room for them. */
  overlay: boolean
  onResize(width: number): void
  children: JSX.Element
}) {
  let column!: HTMLDivElement
  /** The width under the pointer; stored once the drag ends. */
  const [dragged, setDragged] = createSignal<number>()

  const limit = (width: number) => {
    const room = props.overlay ? props.panelWidth * 0.9 : props.panelWidth - MIN_DIFFS_WIDTH

    return Math.round(Math.max(MIN_WIDTH, Math.min(width, MAX_WIDTH, room)))
  }

  const drop = () => {
    const width = dragged()

    setDragged(undefined)
    if (width !== undefined) props.onResize(width)
  }

  return (
    <div class="viewed-side" ref={column} style={{ width: `${limit(dragged() ?? props.width)}px` }}>
      <div
        class="viewed-resize"
        data-dragging={dragged() !== undefined}
        onPointerDown={(event) => {
          if (event.button !== 0) return

          // Keeps the drag from selecting the text it passes over.
          event.preventDefault()
          event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerMove={(event) => {
          if (!event.currentTarget.hasPointerCapture(event.pointerId)) return

          setDragged(limit(column.getBoundingClientRect().right - event.clientX))
        }}
        onLostPointerCapture={drop}
      />
      {props.children}
    </div>
  )
}
