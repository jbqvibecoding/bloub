import { create, refill } from './dom.js'
import { renderPicture } from './export.js'
import { canRenderFilm, renderFilm } from './film.js'
import { PadTabs, createButton, nameButton } from './pad-buttons.js'
import type { PictureOptions } from './export.js'
import type { PadIcon } from './pad-icons.js'
import type { PadTexts } from './pad-labels.js'

type Kind = (typeof KINDS)[number]

interface SharePageOptions {
  onFile: (file: File) => void
}

/** What people can take with them. */
const KINDS = ['picture', 'cutout', 'film'] as const satisfies readonly PadIcon[]

/** Names of the files without their ending. */
const NAMES: Record<Kind, string> = {
  picture: 'my-bot',
  cutout: 'my-bot-cut-out',
  film: 'my-bot',
}

/** Milliseconds after which a browser has certainly read a file that it saves. */
const SAVED = 60_000

function isAbort(problem: unknown) {
  return problem instanceof DOMException && problem.name === 'AbortError'
}

/** Hand a file to the share sheet of a phone, or save it on a computer. */
async function handOver(file: File) {
  const data = {
    files: [file],
  }

  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.(data)) {
    try {
      await navigator.share(data)

      return
    } catch (problem) {
      // People may change their mind.
      if (isAbort(problem)) {
        return
      }
    }
  }

  const link = create('a', '')
  link.href = URL.createObjectURL(file)
  link.download = file.name
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(link.href), SAVED)
}

/** The page of the pad on which a bot becomes a picture or a film. */
class SharePage {
  readonly close = createButton('', 'remove')
  /** What the picture looks like. It covers the paper. */
  readonly preview = create('div', 'result')
  readonly #title = create('strong', '')
  readonly bar = create('div', 'bar', this.close, this.#title)
  readonly #label = create('span', '')
  readonly #send = createButton('send', 'share')
  readonly panel = create('div', 'panel', this.#send)
  readonly tabs: PadTabs<Kind>
  readonly #onFile: (file: File) => void
  #texts: PadTexts | null = null
  #options: PictureOptions | null = null
  #isCalm = false
  #kind: Kind = 'picture'
  #files = new Map<Kind, File>()
  #job: AbortController | null = null
  #isChecked = false
  #url = ''

  constructor({ onFile }: SharePageOptions) {
    this.#onFile = onFile
    this.tabs = new PadTabs(KINDS, (kind) => this.#pick(kind))
    this.#send.append(this.#label)
    this.#send.addEventListener('click', this.#use)
    this.preview.addEventListener('pointerdown', (event) => event.stopPropagation())
    this.panel.setAttribute('role', 'tabpanel')
  }

  name(texts: PadTexts) {
    this.#texts = texts
    this.#title.textContent = texts.share
    this.tabs.name(texts)
    nameButton(this.close, texts.back)
  }

  /** Begin with a picture of a bot, or go on with another bot. `isCalm` keeps films from playing on their own. */
  open(options: PictureOptions, isCalm: boolean) {
    this.#options = options
    this.#isCalm = isCalm
    this.#files.clear()
    this.#pick(this.#kind)

    if (!this.#isChecked) {
      this.#isChecked = true
      void this.#checkFilm()
    }
  }

  /** Stop all work and forget the files. */
  clear() {
    this.#job?.abort()
    this.#job = null
    this.#options = null
    this.#kind = 'picture'
    this.#files.clear()
    this.#show(null)
  }

  /** Leave out the film where the browser cannot write one, such as WebKitGTK without its plugins. */
  async #checkFilm() {
    this.tabs.offer('film', await canRenderFilm())
  }

  #pick(kind: Kind) {
    this.#kind = kind
    this.tabs.pick(kind)
    this.preview.classList.toggle('bare', kind === 'cutout')
    this.panel.setAttribute('aria-label', this.#texts![kind])
    void this.#make(kind)
  }

  /** Make the file of a kind, unless it is there already. */
  async #make(kind: Kind) {
    this.#job?.abort()
    const job = new AbortController()
    const known = this.#files.get(kind)
    this.#job = job

    if (known) {
      this.#present(kind, known)

      return
    }

    this.#show(null)
    this.#tell(kind === 'film' ? 0 : null, false)

    try {
      const blob = await this.#render(kind, job.signal)

      if (job.signal.aborted) {
        return
      }

      const ending = blob.type.includes('png') ? 'png' : blob.type.includes('mp4') ? 'mp4' : 'webm'
      const file = new File([blob], `${NAMES[kind]}.${ending}`, {
        type: blob.type,
      })
      this.#files.set(kind, file)
      this.#present(kind, file)
    } catch (problem) {
      if (!job.signal.aborted) {
        console.error(problem)
        this.#show(null)
        this.#tell(null, true)
        this.#label.textContent = this.#texts!.failed
      }
    }
  }

  #render(kind: Kind, signal: AbortSignal): Promise<Blob> {
    const options = this.#options!

    if (kind !== 'film') {
      return renderPicture(
        kind === 'cutout'
          ? {
              ...options,
              background: 'transparent',
            }
          : options,
      )
    }

    return renderFilm({
      ...options,
      signal,

      // The film shows while it is made.
      onProgress: (share, canvas) => {
        if (canvas.parentNode !== this.preview) {
          this.#show(canvas)
        }

        this.#tell(share, false)
      },
    })
  }

  /** Show a finished file. */
  #present(kind: Kind, file: File) {
    const url = URL.createObjectURL(file)
    this.#show(kind === 'film' ? this.#createPlayer(url) : this.#createPicture(url, this.#texts![kind]))
    this.#url = url
    this.#tell(null, true)
  }

  #createPicture(url: string, name: string) {
    const picture = create('img', '')
    picture.src = url
    picture.alt = name

    return picture
  }

  #createPlayer(url: string) {
    const player = create('video', '')
    player.src = url
    player.loop = true
    player.muted = true
    player.playsInline = true
    player.controls = this.#isCalm
    player.setAttribute('aria-label', this.#texts!.film)

    if (!this.#isCalm) {
      // Some apps want people to start films on their own.
      player.play().catch(() => {
        player.controls = true
      })
    }

    return player
  }

  #show(picture: HTMLElement | null) {
    refill(this.preview, ...(picture ? [picture] : []))

    if (this.#url) {
      URL.revokeObjectURL(this.#url)
      this.#url = ''
    }
  }

  /** Tell how far a film has got, and whether a file is ready. */
  #tell(share: number | null, isReady: boolean) {
    const { send, filming } = this.#texts!
    const percent = Math.floor((share ?? 0) * 100)
    this.#send.disabled = !isReady
    this.#send.classList.toggle('working', share !== null)
    this.#send.style.setProperty('--done', `${percent}%`)
    this.#label.textContent = share === null ? send : filming.replace('{percent}', `${percent}`)
  }

  /** Hand over the file, or try once more to make it. */
  #use = () => {
    const file = this.#files.get(this.#kind)

    if (file) {
      this.#onFile(file)
    } else {
      void this.#make(this.#kind)
    }
  }
}

export { SharePage, handOver }
