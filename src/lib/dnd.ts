/**
 * HTML5 drag and drop between rows. While dragging, the browser exposes only
 * the type names, not the data: what a target must know to accept a drop is
 * therefore part of a type name (lowercase, as the browser reports it).
 */
type Drag = { dataTransfer: DataTransfer; preventDefault: () => void }

const ITEM = 'application/x-twice-item'
const PAGE = 'application/x-twice-book-page'
const inProject = (projectId: string) =>
  `application/x-twice-project-${projectId}`.toLowerCase()
const inBook = (bookId: string) => `application/x-twice-book-${bookId}`.toLowerCase()
const toStage = (stage: string) =>
  `application/x-twice-stage-${stage}`.toLowerCase()

function start(e: Drag, id: string, scope: string, type = ITEM): void {
  e.dataTransfer.setData(type, id)
  e.dataTransfer.setData(scope, '')
  e.dataTransfer.effectAllowed = 'move'
}

/** An Item moving between the Topics and Quick Items of its own project. */
export function dragItemInProject(e: Drag, itemId: string, projectId: string): void {
  start(e, itemId, inProject(projectId))
}

/** A Pipeline component that can be promoted to `stage`. */
export function dragItemToStage(e: Drag, itemId: string, stage: string): void {
  start(e, itemId, toStage(stage))
}

/** A page moving in its book, also to another chapter. */
export function dragPageInBook(e: Drag, pageId: string, bookId: string): void {
  start(e, pageId, inBook(bookId), PAGE)
}

/** Call from `onDragOver`: true, and the drop is allowed, if the target takes it. */
function accept(e: Drag, scope: string): boolean {
  if (!e.dataTransfer.types.includes(scope)) return false
  e.preventDefault()
  e.dataTransfer.dropEffect = 'move'
  return true
}

export const acceptInProject = (e: Drag, projectId: string) =>
  accept(e, inProject(projectId))
export const acceptInBook = (e: Drag, bookId: string) => accept(e, inBook(bookId))
export const acceptToStage = (e: Drag, stage: string) => accept(e, toStage(stage))

export function draggedItemId(e: Drag): string {
  return e.dataTransfer.getData(ITEM)
}

export function draggedPageId(e: Drag): string {
  return e.dataTransfer.getData(PAGE)
}
