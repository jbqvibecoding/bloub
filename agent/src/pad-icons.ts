/** Icon of the drawing pad. */
type PadIcon =
  | 'draw'
  | 'knead'
  | 'stickers'
  | 'letters'
  | 'undo'
  | 'clear'
  | 'surprise'
  | 'share'
  | 'picture'
  | 'cutout'
  | 'film'
  | 'press'
  | 'pull'
  | 'smaller'
  | 'larger'
  | 'turn'
  | 'remove'

/** Lines of every icon in a box of 24 by 24. */
const LINES: Record<PadIcon, string> = {
  draw: 'M4.500 19.500l1-4.300L16 4.700a2.200 2.200 0 0 1 3.200 3.200L8.700 18.500zM13.800 6.900l3.200 3.200',
  knead:
    'M9 12V5.700a1.800 1.800 0 0 1 3.600 0V11M12.600 10.200a1.700 1.700 0 0 1 3.400 0V12M16 11.300a1.600 1.600 0 0 1 3.200 0V15a6 6 0 0 1-6 6h-.7a6 6 0 0 1-4.900-2.500L4.800 14.700a1.600 1.600 0 0 1 2.500-2L9 14.500',
  stickers:
    'M20 12.500V7.500A3.500 3.500 0 0 0 16.500 4h-9A3.500 3.500 0 0 0 4 7.500v9A3.500 3.500 0 0 0 7.500 20h5zM20 12.500h-4a3.500 3.500 0 0 0-3.500 3.500v4M9 9v.8M14 9v.8',
  letters:
    'M3.500 18L8 6l4.500 12M5 14.200h6M20 18v-6.500M20 14.700a2.700 3.200 0 1 1-5.400 0a2.700 3.200 0 1 1 5.400 0',
  undo: 'M8.500 5L4.500 9l4 4M4.500 9h9.500a5.500 5.500 0 0 1 0 11H9',
  clear: 'M5 7h14M9.500 7V4.500h5V7M7 7l.8 12.500h8.400L17 7M10.500 11v5M13.500 11v5',
  surprise:
    'M4.500 19.500L14 10M11.700 7.700l4.600 4.600M18.500 3.500v4M16.500 5.500h4M7 4v3M5.500 5.500h3M19 15v3.500M17.300 16.800h3.500',
  share: 'M12 15V4M8 7.700L12 3.700l4 4M7 11H5.500v9h13v-9H17',
  picture:
    'M6 5h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM4.500 16.500L9 12l3.500 3.500 2.500-2.500 4.500 4.500M15.300 8.800v.1',
  cutout:
    'M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M12 7.700a4.600 4.600 0 1 1 0 9.200a4.600 4.600 0 1 1 0-9.200M10.500 11.800v.9M13.500 11.800v.9',
  film: 'M6.500 5.500h11A2.500 2.500 0 0 1 20 8v8a2.500 2.500 0 0 1-2.500 2.500h-11A2.500 2.500 0 0 1 4 16V8a2.500 2.500 0 0 1 2.500-2.500zM10.200 9v6l5-3z',
  press: 'M12 3v9M8.500 8.700L12 12.200l3.500-3.500M4 15c3.500 0 4.500 4.500 8 4.500s4.500-4.500 8-4.500',
  pull: 'M20.500 12h-9M17 8.500l3.500 3.500-3.500 3.500M9 5.500a6.500 6.500 0 1 0 0 13',
  smaller: 'M5 12h14',
  larger: 'M5 12h14M12 5v14',
  turn: 'M19 12a7 7 0 1 1-2.200-5.100M19 3.500v4h-4',
  remove: 'M6 6l12 12M18 6L6 18',
}

const SVG = 'http://www.w3.org/2000/svg'

/** Draw an icon in the text color. */
function createIcon(id: PadIcon): SVGElement {
  const icon = document.createElementNS(SVG, 'svg')
  const path = document.createElementNS(SVG, 'path')
  icon.setAttribute('viewBox', '0 0 24 24')
  icon.setAttribute('aria-hidden', 'true')
  path.setAttribute('d', LINES[id])
  icon.append(path)

  return icon
}

export { createIcon }
export type { PadIcon }
