// iconExtra.js — (round2) the two bar icons the Studio icon set (design/studio/Icons.dc.html → iconData.js) does not
// have yet: View (an eye) and Layers (two stacked sheets), for the bottom-right bar (design/round2-final.png, frame 1).
// Drawn in the set's own box style — 24 grid, idle #C9CEC9 fills, #1F2321 cut-outs — so <Icon kind="extra"> treats them
// like the set's (active: mint). When Icons.dc.html gains its own View and Layers, drop these and use those.
export const EXTRA = {
  View: {
    viewBox: '0 0 24 24', size: 24,
    body: '<path d="M2.5 12C5 7.6 8.3 5.5 12 5.5s7 2.1 9.5 6.5c-2.5 4.4-5.8 6.5-9.5 6.5S5 16.4 2.5 12z" fill="#C9CEC9"/>'
      + '<circle cx="12" cy="12" r="3.6" fill="#1F2321"/><circle cx="12" cy="12" r="1.6" fill="#C9CEC9"/>',
  },
  Layers: {
    viewBox: '0 0 24 24', size: 24,
    body: '<path d="M12 4l9 5-9 5-9-5z" fill="#C9CEC9"/><path d="M3 13.9l1.6-.9L12 17.1l7.4-4.1 1.6.9-9 5z" fill="#C9CEC9"/>',
  },
}
