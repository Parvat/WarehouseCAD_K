/** (pb-round6 3) A rack's positions in words: "27 PAL", or with positions lost "18 of 27 PAL usable". */
export const palWords = (pal, lost = 0) => { const n = Math.min(pal, Math.max(0, Math.round(lost || 0))); return n ? `${pal - n} of ${pal} PAL usable` : `${pal} PAL` }
