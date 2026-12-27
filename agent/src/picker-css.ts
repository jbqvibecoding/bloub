/**
 * Style sheet of the picker. It takes the font and the text color from the page and mixes its own
 * surfaces from gray, so it suits light and dark pages alike.
 */
const PICKER_CSS = `
:host {
  --accent: var(--agent-accent, #4f6bff);
  --soft: rgba(127, 127, 127, 0.14);
  --line: rgba(127, 127, 127, 0.4);
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  line-height: 1.3;
  -webkit-text-size-adjust: 100%;
}

*,
::before,
::after {
  box-sizing: border-box;
}

[hidden] {
  display: none !important;
}

.top {
  display: flex;
  flex: none;
  align-items: center;
  gap: 14px;
  padding: 0 4px 10px;
}

.bot {
  flex: none;
  width: 112px;
  height: 112px;
}

.now {
  flex: 1;
  min-width: 0;
}

.title {
  margin: 0 0 10px;
  font-size: 1.2em;
  font-weight: 600;
}

/* Names wrap between words. Languages without spaces mark the places with U+200B. */
.title,
.name {
  overflow-wrap: break-word;
  word-break: keep-all;
  text-wrap: balance;
}

input {
  -webkit-appearance: none;
  appearance: none;
  display: block;
  width: 100%;
  height: 38px;
  margin: 0;
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: transparent;
  color: inherit;
  font: inherit;
}

/* iPhones zoom into fields with smaller text. */
@media (pointer: coarse) {
  input {
    font-size: max(16px, 1em);
  }
}

input::placeholder {
  color: inherit;
  opacity: 0.6;
}

.list {
  flex: 1 1 auto;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  padding: 4px 4px 12px;
  -webkit-user-select: none;
  user-select: none;
}

.status {
  flex: none;
  margin: 24px 4px;
  text-align: center;
  opacity: 0.7;
}

/* Only a screen reader needs to hear how many styles are left. */
.status.quiet {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: 0;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}

.heading {
  margin: 18px 6px 6px;
  font-size: max(11px, 0.82em);
  font-weight: 600;
  opacity: 0.7;
}

.cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(90px, 1fr));
  gap: 6px;
}

.card {
  -webkit-appearance: none;
  appearance: none;
  position: relative;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  min-width: 0;
  margin: 0;
  padding: 12px 4px 10px;
  border: 0;
  border-radius: 14px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: max(11px, 0.78em);
  text-align: center;
  cursor: pointer;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
}

.card.wide {
  flex-direction: row;
  gap: 10px;
  width: 100%;
  padding: 8px 12px;
  background: var(--soft);
  font-size: 0.9em;
  text-align: start;
}

.name {
  max-width: 100%;
}

.thumb {
  position: relative;
  flex: none;
  width: 80px;
  height: 86px;
}

.wide .thumb {
  width: 52px;
  height: 54px;
}

.thumb::before {
  content: '';
  position: absolute;
  right: 12%;
  bottom: 4%;
  left: 12%;
  height: 72%;
  border-radius: 50%;
  background: var(--soft);
}

.drawn .thumb::before {
  display: none;
}

/* Pictures have room for sparks and symbols, which a calm avatar leaves empty. */
.thumb canvas {
  position: absolute;
  bottom: 0;
  left: 50%;
  width: 104px;
  height: 104px;
  margin-left: -52px;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.2s;
}

.wide .thumb canvas {
  width: 66px;
  height: 66px;
  margin-left: -33px;
}

.scene .thumb canvas {
  width: 92px;
  height: 92px;
  margin-left: -46px;
}

.drawn .thumb canvas {
  opacity: 1;
}

@media (hover: hover) {
  .card:hover {
    background: var(--soft);
  }
}

.card:active .thumb {
  transform: scale(0.95);
}

.card[aria-selected='true'] {
  box-shadow: inset 0 0 0 2px var(--accent);
}

/* A check mark, for everyone who does not see the ring. It lies on top of the picture. */
.card[aria-selected='true']::before {
  content: '';
  position: absolute;
  z-index: 1;
  top: 8px;
  right: 8px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--accent);
}

.card[aria-selected='true']::after {
  content: '';
  position: absolute;
  z-index: 1;
  top: 11px;
  right: 14px;
  width: 6px;
  height: 10px;
  border: solid #fff;
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
}

.card.wide[aria-selected='true']::before {
  top: calc(50% - 9px);
  right: 14px;
}

.card.wide[aria-selected='true']::after {
  top: calc(50% - 6px);
  right: 20px;
}

.card:focus,
input:focus {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

.card:focus:not(:focus-visible) {
  outline: none;
}

@media (prefers-reduced-motion: reduce) {
  .thumb canvas {
    transition: none;
  }

  .card:active .thumb {
    transform: none;
  }
}

@media (forced-colors: active) {
  .card[aria-selected='true'] {
    outline: 3px solid Highlight;
    outline-offset: -3px;
  }
}
`

export { PICKER_CSS }
