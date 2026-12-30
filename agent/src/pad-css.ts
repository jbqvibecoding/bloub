/**
 * Style sheet of the drawing pad. Like the picker, it takes the font and the text color from the page and
 * mixes its own surfaces from gray. The paper and the tiles below the stickers stay light, because the
 * crayons are made for that.
 */
const PAD_CSS = `
:host {
  --accent: var(--agent-accent, #4f6bff);
  --paper: var(--agent-paper, #fbf8f1);
  --soft: rgba(127, 127, 127, 0.14);
  --line: rgba(127, 127, 127, 0.4);
  --tile: #eeebe3;
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 8px;
  height: 100%;
  min-height: 0;
  line-height: 1.3;
  -webkit-text-size-adjust: 100%;
  -webkit-user-select: none;
  user-select: none;
  -webkit-touch-callout: none;
}

*,
::before,
::after {
  box-sizing: border-box;
}

[hidden] {
  display: none !important;
}

button {
  -webkit-appearance: none;
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 12px;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
}

button:disabled {
  opacity: 0.35;
  cursor: default;
}

svg {
  flex: none;
  width: 22px;
  height: 22px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
  pointer-events: none;
}

.bar {
  display: flex;
  flex: none;
  align-items: center;
  gap: 2px;
  min-width: 0;
}

.bar button {
  flex: none;
  min-width: 42px;
  height: 42px;
}

.bar .gap {
  flex: 1 1 0;
}

.bar strong {
  flex: 1 1 0;
  min-width: 0;
  padding-right: 42px;
  overflow: hidden;
  font-weight: 600;
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.save {
  margin-left: 6px;
  padding: 0 18px;
  background: var(--accent);
  color: #fff;
  font-weight: 600;
}

.paper {
  position: relative;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 180px;
  overflow: hidden;
  border-radius: 20px;
  background: var(--paper);
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.07);
  color: #2e2b30;
  cursor: crosshair;
  outline: none;
  touch-action: none;
}

.paper.hands {
  cursor: grab;
}

.paper.busy {
  cursor: grabbing;
}

.paper > canvas {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

/* A line that draws itself shows what to do. */
.empty {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  padding: 16px;
  text-align: center;
  pointer-events: none;
}

.empty > svg {
  flex: 0 1 auto;
  width: 42%;
  max-width: 190px;
  height: auto;
  min-height: 40px;
  opacity: 0.2;
  stroke-width: 5;
}

.empty > svg path {
  stroke-dasharray: 100;
  animation: trace 5s ease-in-out infinite;
}

.empty > svg path + path {
  animation-name: dots;
}

@keyframes trace {
  0%,
  6% {
    stroke-dashoffset: 100;
  }

  40%,
  88% {
    stroke-dashoffset: 0;
    opacity: 1;
  }

  98%,
  100% {
    stroke-dashoffset: 0;
    opacity: 0;
  }
}

@keyframes dots {
  0%,
  42% {
    opacity: 0;
  }

  48%,
  88% {
    opacity: 1;
  }

  98%,
  100% {
    opacity: 0;
  }
}

.empty p {
  max-width: 20em;
  margin: 0;
  opacity: 0.62;
}

.pill {
  height: 42px;
  padding: 0 18px 0 14px;
  border-radius: 21px;
  background: rgba(46, 43, 48, 0.08);
  font-weight: 600;
  pointer-events: auto;
}

.note {
  position: absolute;
  z-index: 2;
  top: 12px;
  left: 50%;
  max-width: calc(100% - 24px);
  margin: 0;
  padding: 8px 14px;
  border-radius: 18px;
  background: rgba(46, 43, 48, 0.88);
  color: #fff;
  font-size: 0.9em;
  text-align: center;
  opacity: 0;
  pointer-events: none;
  transform: translate(-50%, -8px);
  transition:
    opacity 0.2s,
    transform 0.2s;
}

.note.shown {
  opacity: 1;
  transform: translate(-50%, 0);
}

/* A picture or a film of the bot, like a photo on the paper. */
.result {
  position: absolute;
  z-index: 1;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 18px;
  background: var(--paper);
  cursor: default;
  touch-action: auto;
  -webkit-touch-callout: default;
}

/* The bot stays in sight until its picture is there. */
.result:empty {
  background: transparent;
}

.result > * {
  flex: 0 1 auto;
  width: auto;
  height: auto;
  min-width: 0;
  max-width: 100%;
  max-height: 100%;
  aspect-ratio: 1;
  border-radius: 18px;
  box-shadow:
    0 0 0 1px rgba(0, 0, 0, 0.06),
    0 6px 26px rgba(0, 0, 0, 0.16);
}

/* Squares show where a picture is transparent. */
.result.bare > * {
  background: repeating-conic-gradient(rgba(46, 43, 48, 0.09) 0 25%, #fff 0 50%) 50% / 24px 24px;
}

.send {
  position: relative;
  align-self: center;
  width: 100%;
  max-width: 440px;
  min-height: 50px;
  padding: 8px 18px;
  overflow: hidden;
  border-radius: 25px;
  background: var(--accent);
  color: #fff;
  font-weight: 600;
}

.send > * {
  position: relative;
}

/* A bar behind the text grows while a film is made. */
.send.working {
  background: var(--soft);
  color: inherit;
  opacity: 1;
}

.send.working::before {
  content: '';
  position: absolute;
  inset: 0 auto 0 0;
  width: var(--done);
  background: var(--accent);
  opacity: 0.35;
}

/* Only for people who listen to the page. */
.news {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

/* Frame around the chosen sticker, and what can be done with it. */
.frame {
  position: absolute;
  top: 0;
  left: 0;
  border: 2px dashed rgba(46, 43, 48, 0.55);
  border-radius: 14px;
  pointer-events: none;
}

.handles {
  position: absolute;
  z-index: 1;
  top: 0;
  left: 0;
  display: flex;
  padding: 3px;
  border-radius: 14px;
  background: #fff;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.2);
  cursor: default;
}

.handles button {
  width: 40px;
  height: 38px;
}

.panel {
  display: flex;
  flex: none;
  flex-direction: column;
  justify-content: center;
  gap: 8px;
  height: 116px;
  min-width: 0;
}

.crayons {
  display: flex;
  flex: none;
  justify-content: space-between;
  max-width: 460px;
  width: 100%;
  margin: 0 auto;
}

.crayon {
  flex: 1 1 0;
  min-width: 0;
  height: 44px;
  border-radius: 14px;
}

.crayon span {
  position: relative;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--color);
  box-shadow:
    inset 0 0 0 1px rgba(127, 127, 127, 0.45),
    inset 0 -3px 5px rgba(0, 0, 0, 0.12);
  transition: transform 0.15s;
}

/* The color of the bot itself has eyes. */
.crayon.main span::before,
.crayon.main span::after {
  content: '';
  position: absolute;
  top: 9px;
  left: 7px;
  width: 4px;
  height: 8px;
  border-radius: 2px;
  background: var(--eyes, #fff3dc);
}

.crayon.main span::after {
  right: 7px;
  left: auto;
}

.crayon[aria-pressed='true'] span {
  box-shadow:
    inset 0 0 0 1px rgba(127, 127, 127, 0.45),
    inset 0 -3px 5px rgba(0, 0, 0, 0.12),
    0 0 0 3px var(--accent);
  transform: scale(1.08);
}

.thickness {
  position: relative;
  display: block;
  flex: none;
  width: 100%;
  max-width: 440px;
  height: 40px;
  margin: 0 auto;
  padding: 0 8px;
}

/* A wedge from thin to thick. */
.thickness::before {
  content: '';
  position: absolute;
  top: 12px;
  right: 20px;
  left: 20px;
  height: 16px;
  background: var(--line);
  clip-path: polygon(0 45%, 100% 0, 100% 100%, 0 55%);
}

.thickness:dir(rtl)::before {
  transform: scaleX(-1);
}

input {
  -webkit-appearance: none;
  appearance: none;
  position: relative;
  display: block;
  width: 100%;
  height: 40px;
  margin: 0;
  background: transparent;
  cursor: pointer;
}

input::-webkit-slider-runnable-track {
  height: 28px;
  background: transparent;
}

input::-moz-range-track {
  background: transparent;
}

input::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 28px;
  height: 28px;
  border: 0;
  border-radius: 50%;
  background: #fff;
  box-shadow:
    0 0 0 1px rgba(0, 0, 0, 0.12),
    0 2px 6px rgba(0, 0, 0, 0.25);
}

input::-moz-range-thumb {
  width: 28px;
  height: 28px;
  border: 0;
  border-radius: 50%;
  background: #fff;
  box-shadow:
    0 0 0 1px rgba(0, 0, 0, 0.12),
    0 2px 6px rgba(0, 0, 0, 0.25);
}

.tips {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-width: 460px;
  margin: 0 auto;
}

.tip {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0;
}

.tip svg {
  width: 40px;
  height: 40px;
  padding: 8px;
  border-radius: 12px;
  background: var(--soft);
}

.tray {
  display: flex;
  gap: 4px;
  overflow-x: auto;
  overflow-y: hidden;
  padding: 2px 4px 6px;
  touch-action: pan-x;
  scrollbar-width: none;
}

.tray::-webkit-scrollbar {
  display: none;
}

.tray button {
  position: relative;
  flex: none;
  width: 56px;
  height: 56px;
  border-radius: 14px;
  background: var(--tile);
  touch-action: pan-x;
  cursor: grab;
}

.tray canvas {
  width: 50px;
  height: 50px;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.2s;
}

.tray .drawn canvas {
  opacity: 1;
}

.ghost {
  position: absolute;
  z-index: 3;
  top: 0;
  left: 0;
  pointer-events: none;
}

.tabs {
  display: flex;
  flex: none;
  gap: 4px;
}

.tab {
  flex: 1 1 0;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  min-height: 52px;
  padding: 5px 2px;
  border-radius: 14px;
  font-size: max(11px, 0.78em);
  opacity: 0.75;
}

.tab[aria-selected='true'] {
  background: var(--soft);
  color: var(--accent);
  font-weight: 600;
  opacity: 1;
}

/* Beside each other where the pad is wide and low. */
:host(.wide) {
  display: grid;
  grid-template: 'paper bar' auto 'paper tabs' auto 'paper panel' minmax(0, 1fr) / minmax(0, 1fr) 286px;
  gap: 8px 14px;
}

:host(.wide) .bar {
  grid-area: bar;
}

:host(.wide) .paper {
  grid-area: paper;
  min-height: 0;
}

:host(.wide) .panel {
  grid-area: panel;
  justify-content: flex-start;
  height: auto;
  min-height: 0;
  padding: 0 4px;
  overflow: hidden;
}

:host(.wide) .tips {
  margin: 8px 0 0;
}

:host(.wide) .tabs {
  grid-area: tabs;
}

:host(.wide) .tray {
  flex-wrap: wrap;
  align-content: flex-start;
  overflow-x: hidden;
  overflow-y: auto;
  min-height: 0;
  touch-action: pan-y;
}

:host(.wide) .tray button {
  touch-action: pan-y;
}

@media (hover: hover) {
  .bar button:not(.save, :disabled):hover,
  .tab:hover,
  .crayon:hover {
    background: var(--soft);
  }

  .save:not(:disabled):hover {
    filter: brightness(1.08);
  }

  .pill:hover {
    background: rgba(46, 43, 48, 0.13);
  }

  .handles button:hover {
    background: rgba(46, 43, 48, 0.08);
  }
}

button:active svg,
.tray button:active canvas {
  transform: scale(0.92);
}

button:focus-visible,
input:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

@media (prefers-color-scheme: dark) {
  :host {
    --paper: var(--agent-paper, #ece7dc);
  }
}

@media (prefers-reduced-motion: reduce) {
  .empty > svg path {
    animation: none;
  }

  .note,
  .crayon span,
  .tray canvas {
    transition: none;
  }
}

@media (forced-colors: active) {
  .crayon span {
    forced-color-adjust: none;
  }

  .crayon[aria-pressed='true'],
  .tab[aria-selected='true'] {
    outline: 3px solid Highlight;
    outline-offset: -3px;
  }
}
`

export { PAD_CSS }
