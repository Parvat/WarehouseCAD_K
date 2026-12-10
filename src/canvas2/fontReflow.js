// fontReflow.js — the plan's text laid out again once the web fonts are in.
//
// The canvas fonts (JetBrains Mono, Plus Jakarta Sans, Oswald — index.html) come from the network. A Konva Text measures
// its lines once, when it is made or its text / font changes; a label made before its font had loaded kept the fallback
// face's widths (narrower, so a centred value sat off its place) until something happened to rebuild it — and then the
// plan redrew differently with nothing changed in the layout. Here, each time fonts finish loading, every Text on the
// stage is measured again and the stage redrawn.
import { useEffect } from 'react'

/** Measures every Text of `stage` again (Konva keeps its lines from when it was made) and redraws. */
export function reflowText(stage) {
  if (!stage) return
  for (const t of stage.find('Text')) t._setTextData?.()
  stage.batchDraw()
}

/** Keeps the text of the stage in `stageRef` measured in the loaded fonts: when fonts finish loading, and once now. */
export function useFontReflow(stageRef, ready = true) {
  useEffect(() => {
    const fonts = typeof document !== 'undefined' ? document.fonts : null
    if (!ready || !fonts?.addEventListener) return undefined
    let live = true
    const reflow = () => { if (live) reflowText(stageRef.current) }
    fonts.addEventListener('loadingdone', reflow)
    fonts.ready?.then(reflow)          // a font that finished before this listened
    return () => { live = false; fonts.removeEventListener('loadingdone', reflow) }
  }, [stageRef, ready])
}
