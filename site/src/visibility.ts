// Only pause decorative loops. Scene transitions must still be able to finish.
export function watchMotion() {
  const update = () => document.documentElement.classList.toggle('page-hidden', document.hidden)
  document.addEventListener('visibilitychange', update)
  update()

  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      entry.target.classList.toggle('offscreen', !entry.isIntersecting)
    }
  })
  document.querySelectorAll('.tag, #start-demo > svg, #start-demo span, figcaption, #bristol, .cursor, .try-it svg, #actor')
    .forEach(element => observer.observe(element))
}
