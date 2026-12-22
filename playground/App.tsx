import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ASSET_URLS } from '#textures'
import { BloubBot, COLORS, EXPRESSIONS, POSES, SEQUENCE, SHAPES } from '@meowsora/bloub-react'
import type { ExpressionId, StateId } from '@meowsora/bloub-react'
import {
  DEFAULT_TRANSITION,
  PLUSH_CHARACTERS,
  PLUSH_STATES,
  PLUSH_TRANSITIONS,
  PlushBot,
} from '@meowsora/bloub-react/plush'
import type {
  PlushCharacterId,
  PlushShapeId,
  PlushState,
  PlushTransition,
} from '@meowsora/bloub-react/plush'

type Motion = StateId | PlushState

const flatStates: StateId[] = [...SEQUENCE, 'swirl']
const icons = {
  reset: 'M3 4v6h6 M3.8 10A8.5 8.5 0 1 1 5 17',
  moon: 'M20.6 14A9 9 0 0 1 10 3.4 9 9 0 1 0 20.6 14Z',
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  check: 'm5 12 4.5 4.5L19 7',
  pause: 'M8 5v14M16 5v14',
  play: 'M6 4v16l13-8Z',
  arrow: 'm6 9 6 6 6-6',
}

function label(id: string) {
  return id.charAt(0).toUpperCase() + id.slice(1)
}

function darkPaper(hex: string, dark: boolean) {
  function channel(offset: number) {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }

  // Keep the selected theme for midtones. Switch the preview surface when
  // the body is too close to the light or dark background.
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
  return dark ? luminance > 0.12 : luminance > 0.4
}

function loadTexture(file: string) {
  return new Promise<void>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve()
    image.onerror = () => reject(new Error(file))
    image.src = ASSET_URLS[file]!
  })
}

function useCharacter() {
  const [selection, setSelection] = useState<PlushCharacterId | ''>('')
  const [character, setCharacter] = useState<PlushCharacterId | ''>('')
  const [error, setError] = useState('')

  // Keep the last usable option if a preset is missing from the deployment.
  useEffect(() => {
    const preset = PLUSH_CHARACTERS.find(({ id }) => id === selection)

    if (!preset || character === selection) {
      return
    }

    let active = true
    const files = [preset.body, ...preset.pads.flatMap(({ images }) => [images.x, images.y])]
    void Promise.all(files.map(loadTexture)).then(
      () => {
        if (active) {
          setCharacter(selection)
        }
      },
      () => {
        if (active) {
          setError(label(selection) + ' unavailable')
          setSelection(character)
        }
      },
    )

    return () => {
      active = false
    }
  }, [selection, character])

  function choose(next: PlushCharacterId | '') {
    setError('')
    setSelection(next)

    if (!next) {
      setCharacter('')
    }
  }

  return { selection, character, choose, error }
}

function Icon({ name }: { name: keyof typeof icons }) {
  return (
    <svg
      aria-hidden="true"
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === 'pause' ? 3 : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[name]} />
    </svg>
  )
}

function App() {
  const [dark, setDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches)
  const [reset, setReset] = useState(0)

  return (
    <div className="app" data-theme={dark ? 'dark' : 'light'}>
      <header>
        <div className="wrap bar">
          <div className="brand">
            <BloubBot
              shape="ghost"
              color="#6954ec"
              expression="curious"
              state="idle"
              frozenAt={1}
              size={48}
              paper="#ffffff"
            />
            Bloub
          </div>
          <h1>Playground</h1>
          <button className="reset" onClick={() => setReset(reset + 1)}>
            <Icon name="reset" />
            Reset
          </button>
          <button
            className="theme"
            aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
            onClick={() => setDark(!dark)}
          >
            <Icon name={dark ? 'sun' : 'moon'} />
          </button>
        </div>
      </header>
      <Preview key={reset} dark={dark} />
    </div>
  )
}

function Preview({ dark }: { dark: boolean }) {
  const [shape, setShape] = useState<PlushShapeId>('ghost')
  const [expression, setExpression] = useState<ExpressionId>('curious')
  const [color, setColor] = useState('#8b5cf6')
  const { selection, character, choose, error } = useCharacter()
  const [transition, setTransition] = useState<PlushTransition>(DEFAULT_TRANSITION)
  const [size, setSize] = useState(280)
  const [still, setStill] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [follow, setFollow] = useState(false)
  const [gallery, setGallery] = useState<'flat' | 'plush'>('flat')
  const [motion, setMotion] = useState<Motion>('idle')
  const [replay, setReplay] = useState(0)

  const preview = useRef<HTMLDivElement>(null)
  const [available, setAvailable] = useState(320)

  useLayoutEffect(() => {
    const panel = preview.current!
    const observer = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width > 0) {
        setAvailable(Math.floor(entry.contentRect.width))
      }
    })
    observer.observe(panel)
    return () => observer.disconnect()
  }, [])

  const flat = flatStates.find((state) => state === motion) ?? 'idle'
  const plush = PLUSH_STATES.find((state) => state === motion) ?? 'idle'

  const appearance = {
    shape,
    color,
    expression,
  }

  const plushAppearance = character ? { character } : appearance

  const displayed = Math.min(size, available)
  const common = {
    size: displayed,
    follow: follow && !still,
    fps: 30,
  }

  const contrast = darkPaper(color, dark)
  const theme = contrast ? 'dark' : 'light'
  const paper = contrast ? '#222431' : '#f1f3fe'
  const thumbnail = dark ? '#242530' : '#ffffff'

  function selectMotion(next: Motion) {
    if (motion === next) {
      setReplay((n) => n + 1)
    }

    setMotion(next)
  }

  return (
    <main className="wrap">
      <section className="panel stage" aria-label="Compare avatars">
        <div className="pair" data-theme={theme}>
          <div className="canvas flat">
            <h2>Flat</h2>
            <BloubBot
              key={`flat-${replay}-${still}`}
              {...appearance}
              {...common}
              paper={paper}
              state={flat}
              frozenAt={still ? POSES[flat] : undefined}
              ariaLabel={`Flat avatar, ${label(flat)}`}
            />
            <span className="caption">{label(flat)}</span>
          </div>
          <div className="canvas plush" ref={preview}>
            <h2>Plush</h2>
            <label className="character select">
              <select
                aria-label="Plush character"
                value={selection}
                onChange={(e) => choose(e.target.value as PlushCharacterId | '')}
              >
                <option value="">Match flat</option>
                {PLUSH_CHARACTERS.map(({ id }) => (
                  <option value={id} key={id}>
                    {label(id)}
                  </option>
                ))}
              </select>
              <Icon name="arrow" />
            </label>
            <PlushBot
              key={`plush-${replay}-${still}`}
              {...plushAppearance}
              {...common}
              state={plush}
              transition={transition}
              frozenAt={still ? 1 : undefined}
              ariaLabel={`Plush avatar, ${label(plush)}`}
            />
            <span className="caption" role="status">
              {error || (selection !== character ? 'Loading…' : label(plush))}
            </span>
          </div>
        </div>
        <div className="toolbar">
          <button className="playback" onClick={() => setStill(!still)}>
            <Icon name={still ? 'play' : 'pause'} />
            {still ? 'Play' : 'Freeze'}
          </button>
          <label className="size">
            Size
            <input
              type="range"
              min="16"
              max="320"
              step="1"
              value={size}
              onChange={(e) => setSize(e.target.valueAsNumber)}
            />
            <output
              aria-label={
                displayed < size ? `Requested ${size} px, displayed at ${displayed} px` : undefined
              }
            >
              {displayed < size ? `${size} → ${displayed} px` : `${size} px`}
            </output>
          </label>
          <label className="follow">
            <input
              type="checkbox"
              role="switch"
              checked={follow && !still}
              disabled={still}
              onChange={(e) => setFollow(e.target.checked)}
            />
            Follow cursor
          </label>
        </div>
      </section>
      <section className="panel controls" aria-label="Avatar appearance">
        <div>
          <h2>
            Shape <span>{label(shape)}</span>
          </h2>
          <div className="shapes">
            {SHAPES.map(({ id }) => (
              <button
                key={id}
                aria-label={label(id)}
                title={label(id)}
                aria-pressed={id === shape}
                onClick={() => {
                  setShape(id)
                  choose('')
                }}
              >
                <BloubBot
                  size={42}
                  shape={id}
                  frozenAt={1}
                  state="idle"
                  color={id === shape ? '#7555de' : dark ? '#d1d2df' : '#4b4e61'}
                  paper={thumbnail}
                />
              </button>
            ))}
          </div>
        </div>
        <div>
          <h2>
            Color{' '}
            <label className="hex">
              {color.toUpperCase()}
              <input
                aria-label="Custom color"
                type="color"
                value={color}
                onChange={(e) => {
                  setColor(e.target.value)
                  choose('')
                }}
              />
            </label>
          </h2>
          <div className="colors">
            {COLORS.map(({ id, hex }) => (
              <button
                key={id}
                aria-label={label(id)}
                title={label(id)}
                aria-pressed={color === hex}
                style={{ background: hex }}
                onClick={() => {
                  setColor(hex)
                  choose('')
                }}
              >
                {color === hex && <Icon name="check" />}
              </button>
            ))}
          </div>
        </div>
        <div className="options">
          <label>
            Expression
            <span className="select">
              <select
                value={expression}
                onChange={(e) => {
                  setExpression(e.target.value as ExpressionId)
                  choose('')
                  setMotion('idle')
                }}
              >
                {EXPRESSIONS.map(({ id }) => (
                  <option key={id} value={id}>
                    {label(id)}
                  </option>
                ))}
              </select>
              <Icon name="arrow" />
            </span>
          </label>
          <label>
            Plush transition
            <span className="select">
              <select value={transition} onChange={(e) => setTransition(e.target.value as PlushTransition)}>
                {PLUSH_TRANSITIONS.map((id) => (
                  <option key={id} value={id}>
                    {label(id)}
                  </option>
                ))}
              </select>
              <Icon name="arrow" />
            </span>
          </label>
        </div>
      </section>
      <section className="panel gallery" data-theme={theme} aria-label="Animation states">
        <div className="section-heading">
          <h2>States</h2>
          <div className="tabs">
            <button aria-pressed={gallery === 'flat'} onClick={() => setGallery('flat')}>
              Flat
            </button>
            <button aria-pressed={gallery === 'plush'} onClick={() => setGallery('plush')}>
              Plush
            </button>
          </div>
        </div>
        <div className={`states ${gallery}-states`}>
          {gallery === 'flat'
            ? flatStates.map((id) => (
                <button
                  key={id}
                  aria-label={label(id)}
                  aria-pressed={id === flat}
                  onClick={() => selectMotion(id)}
                >
                  <BloubBot
                    {...appearance}
                    paper={contrast ? '#242530' : '#ffffff'}
                    size={54}
                    state={id}
                    frozenAt={POSES[id]}
                  />
                  {label(id)}
                </button>
              ))
            : PLUSH_STATES.map((id) => (
                <button
                  key={id}
                  aria-label={label(id)}
                  aria-pressed={id === plush}
                  onClick={() => selectMotion(id)}
                >
                  <PlushBot {...plushAppearance} size={54} state={id} frozenAt={1} />
                  {label(id)}
                </button>
              ))}
        </div>
      </section>
    </main>
  )
}

export { App }
