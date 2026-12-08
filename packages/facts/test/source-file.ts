import { type SourceFile, hashContent } from "../src/index.ts";

export const sourceFile = (path: string, content = `// ${path}\n`): SourceFile => ({
  path,
  content,
  hash: hashContent(content),
});
