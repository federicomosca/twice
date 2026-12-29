const PICKER_ID = 'file-picker'

/** The system window to choose files; nothing happens when it is cancelled. */
export function pickFiles(
  onPick: (files: File[]) => void,
  { accept = '', multiple = false } = {},
): void {
  // It stays in the page until it answers: a loose one could be forgotten.
  document.getElementById(PICKER_ID)?.remove()
  const input = document.createElement('input')
  Object.assign(input, { id: PICKER_ID, type: 'file', accept, multiple, hidden: true })
  input.addEventListener('change', () => {
    const files = Array.from(input.files ?? [])
    input.remove()
    if (files.length) onPick(files)
  })
  document.body.append(input)
  input.click()
}
