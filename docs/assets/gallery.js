// Lightbox galeri "Tampilan aplikasi". Tanpa JavaScript, tautan tetap membuka gambar biasa.
(() => {
  const links = [...document.querySelectorAll('.preview a')]
  if (!links.length || typeof HTMLDialogElement !== 'function') return

  const dialog = document.createElement('dialog')
  dialog.className = 'lightbox'
  dialog.setAttribute('aria-label', 'Pratinjau tangkapan layar')
  dialog.innerHTML = `
    <figure>
      <img alt="">
      <figcaption></figcaption>
    </figure>
    <button type="button" class="lightbox-close" aria-label="Tutup">&times;</button>
    <button type="button" class="lightbox-nav lightbox-prev" aria-label="Gambar sebelumnya">&#8592;</button>
    <button type="button" class="lightbox-nav lightbox-next" aria-label="Gambar berikutnya">&#8594;</button>`
  document.body.append(dialog)

  const image = dialog.querySelector('img')
  const caption = dialog.querySelector('figcaption')
  let current = 0

  function show(index) {
    current = (index + links.length) % links.length
    const link = links[current]
    const thumb = link.querySelector('img')
    image.src = link.href
    image.alt = thumb?.alt ?? ''
    caption.textContent = link.closest('figure')?.querySelector('figcaption b')?.textContent ?? ''
  }

  links.forEach((link, index) => link.addEventListener('click', (event) => {
    event.preventDefault()
    show(index)
    dialog.showModal()
  }))
  dialog.querySelector('.lightbox-close').addEventListener('click', () => dialog.close())
  dialog.querySelector('.lightbox-prev').addEventListener('click', () => show(current - 1))
  dialog.querySelector('.lightbox-next').addEventListener('click', () => show(current + 1))
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close() })
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') show(current - 1)
    if (event.key === 'ArrowRight') show(current + 1)
  })
  dialog.addEventListener('close', () => links[current].focus())
})()
