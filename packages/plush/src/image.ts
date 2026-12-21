async function loadImage(url: string, crossOrigin: 'anonymous' | null = 'anonymous') {
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = crossOrigin
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(`plush: unable to load image ${url}`))
    img.src = url
  })

  await image.decode?.()
  return image
}

export { loadImage }
