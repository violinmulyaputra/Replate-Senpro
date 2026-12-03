// Tombol salin (ikon saja) untuk blok perintah. Tanpa JavaScript, blok tetap bisa disorot manual.
(() => {
  if (!navigator.clipboard) return
  const copyIcon = '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>'
  const doneIcon = '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>'

  document.querySelectorAll('pre').forEach((pre) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'copy-button'
    button.setAttribute('aria-label', 'Salin perintah')
    button.title = 'Salin perintah'
    button.innerHTML = copyIcon
    let timer

    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(pre.querySelector('code')?.innerText.trim() ?? pre.innerText.trim())
        button.innerHTML = doneIcon
        button.classList.add('is-done')
        button.setAttribute('aria-label', 'Perintah tersalin')
        clearTimeout(timer)
        timer = setTimeout(() => {
          button.innerHTML = copyIcon
          button.classList.remove('is-done')
          button.setAttribute('aria-label', 'Salin perintah')
        }, 2000)
      } catch {
        button.setAttribute('aria-label', 'Gagal menyalin, sorot teks secara manual')
      }
    })
    pre.classList.add('has-copy')
    pre.append(button)
  })
})()
