import { paragraphSchema } from '@milkdown/preset-commonmark';

import { withPreservedParagraphWhitespace } from './hybridParagraphSchema';

export const hybridParagraphSchema = paragraphSchema.extendSchema((prev) => (ctx) =>
  withPreservedParagraphWhitespace(prev(ctx)),
);
