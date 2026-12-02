// Renders the markdown stored in CMS fields (report sections, etc.).
// Content comes only from editors with write access to the repo.
import { marked } from 'marked';

marked.setOptions({ gfm: true, breaks: false });

export function md(source?: string): string {
  return source ? (marked.parse(source, { async: false }) as string) : '';
}
