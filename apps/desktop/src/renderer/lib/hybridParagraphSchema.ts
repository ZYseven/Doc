type ParagraphSchemaLike = {
  whitespace?: string;
  parseDOM?: ReadonlyArray<any>;
};

export function withPreservedParagraphWhitespace<T extends ParagraphSchemaLike>(schema: T): T {
  return {
    ...schema,
    whitespace: 'pre',
    parseDOM: [{ tag: 'p', preserveWhitespace: 'full' }],
  } as T;
}
