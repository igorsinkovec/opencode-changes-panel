import { Show, createSignal, onCleanup, onMount, type JSX } from "solid-js"

/** How far outside the view its content is already built, so that scrolling rarely reaches an empty place. */
const MARGIN = "600px 0px"

/** Builds its children only once they come near the view of the panel, and holds their room until then. */
export function NearView(props: { height: number; children: JSX.Element }) {
  let host!: HTMLDivElement
  const [seen, setSeen] = createSignal(false)

  onMount(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return

        observer.disconnect()
        setSeen(true)
      },
      { root: host.closest(".viewed"), rootMargin: MARGIN },
    )

    observer.observe(host)
    onCleanup(() => observer.disconnect())
  })

  return (
    <div ref={host} style={{ "min-height": seen() ? "0" : `${props.height}px` }}>
      <Show when={seen()}>{props.children}</Show>
    </div>
  )
}
