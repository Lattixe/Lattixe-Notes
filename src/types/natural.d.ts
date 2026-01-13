declare module 'natural' {
  export class TfIdf {
    addDocument(doc: string[]): void;
    tfidf(term: string, docIndex: number): number;
    tfidfs(terms: string | string[], callback: (i: number, measure: number) => void): void;
    documents: string[][];
  }

  export class WordTokenizer {
    tokenize(text: string): string[];
  }
}

// Also declare the specific paths in case they're used
declare module 'natural/lib/natural/tfidf' {
  export { TfIdf } from 'natural';
}

declare module 'natural/lib/natural/tokenizers/aggressive_tokenizer' {
  export { WordTokenizer } from 'natural';
} 