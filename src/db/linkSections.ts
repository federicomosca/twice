import { linksOn } from './queries'
import type { DocumentOwnerKind } from './types'

/** Which link blocks a Topic or an Item shows. */
export function linkSections(
  kind: DocumentOwnerKind,
  id: string,
): { showUrls: boolean; showLocalPaths: boolean } {
  return {
    showUrls: linksOn(kind, id, 'url'),
    showLocalPaths: linksOn(kind, id, 'path'),
  }
}
