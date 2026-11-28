export function createOnce(fn) {
  let pending
  return (...args) => {
    if (!pending) {
      pending = Promise.resolve().then(() => fn(...args)).finally(() => { pending = undefined })
    }
    return pending
  }
}
