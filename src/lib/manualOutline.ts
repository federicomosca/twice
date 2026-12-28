import { tr } from './i18n/tr'

/** One feature: a foldable title and three short entries. */
export const featureOutline = () =>
  [
    `## ${tr('Feature name')}`,
    ...[tr('What it does'), tr('How it works'), tr('Watch out for')].map(
      (label) => `**${label}**`,
    ),
  ].join('\n\n')
