/** A link to something inside the app, as it is written in a text. */
export const entityAddress = (kind: string, id: string, label: string) =>
  `[${label.replace(/[[\]\\]/g, '\\$&')}](twice://${kind}/${id})`
