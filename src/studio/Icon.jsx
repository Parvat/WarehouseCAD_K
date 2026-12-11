import { TOOLS, RAIL, OBJECTS } from './iconData'
import { ICON } from '../theme/style.js'

/* The one icon set (STUDIO.md §9, design/studio/Icons.dc.html): box style, drawn at 24px only. The markup is copied
   from the design file by scripts/studio-icons.mjs — never redrawn here.
     tool   — the D tools pairs: idle grey, active mint
     rail   — the rail's category icons (object colours; active is the button's fill, not the icon)
     object — the object drawings; used as a tool (Text, Custom area) the idle grey turns mint when active (§9) */
/* the two inks iconData.js is drawn in (Icons.dc.html's) — repainted here to design/STYLE.md §8's icon colours, idle
   #C9CFCA and on #BDF2CF, with the 1.8 px stroke (style-pass). iconData.js stays as generated. */
const SRC_IDLE = String.fromCharCode(35) + 'C9CEC9', SRC_ACTIVE = String.fromCharCode(35) + '7BD3A4'
const IDLE = ICON.idle, ACTIVE = ICON.on
const restyle = (body) => body.split(SRC_IDLE).join(IDLE).split(SRC_ACTIVE).join(ACTIVE).split('stroke-width="1.6"').join(`stroke-width="${ICON.stroke}"`)

/* `color` repaints the idle grey — the frame's dropdown Chevron is 12px in #9AA29C (the muted text); `cut` repaints the
   cut-outs (#1F2321 — the dark island they show through to) for a surface that isn't dark (a light dialog's) */
export function Icon({ name, kind = 'tool', active = false, size = ICON.bar, color, cut, title, style }) {
  let d
  if (kind === 'tool') d = TOOLS[name] && (active ? TOOLS[name].active : TOOLS[name].idle)
  else if (kind === 'rail') d = RAIL[name]
  else d = OBJECTS[name]
  if (!d) return null
  let body = restyle(d.body)
  if (kind === 'object' && active) body = body.split(IDLE).join(ACTIVE)
  if (color && !active) body = body.split(IDLE).join(color)
  if (cut) { const ink = String.fromCharCode(35) + '1F2321'; body = body.split(`fill="${ink}"`).join(`style="fill:${cut}"`).split(`stroke="${ink}"`).join(`style="stroke:${cut}"`) }
  return (
    <svg width={size} height={size} viewBox={d.viewBox} aria-hidden={title ? undefined : 'true'} role={title ? 'img' : undefined}
      aria-label={title} style={{ display: 'block', flexShrink: 0, ...style }} dangerouslySetInnerHTML={{ __html: body }} />
  )
}

export const hasIcon = (name, kind = 'tool') => !!(kind === 'tool' ? TOOLS[name] : kind === 'rail' ? RAIL[name] : OBJECTS[name])
