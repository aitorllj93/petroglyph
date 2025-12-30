import type {
  ISearchEngine,
  SearchDocument,
  SearchResult,
  SearchQueryOptions,
  BM25Options,
} from './types';

/**
 * Tokenize text into lowercase terms
 * Handles Unicode and filters out very short tokens
 */
function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[\s\-_.,;:!?()[\]{}"'`<>/\\|@#$%^&*+=~]+/)
    .filter((token) => token.length > 1);
}

/**
 * Calculate term frequency for a document
 */
function calculateTermFrequency(tokens: string[]): Map<string, number> {
  const tf = new Map<string, number>();
  for (const token of tokens) {
    tf.set(token, (tf.get(token) ?? 0) + 1);
  }
  return tf;
}

/**
 * Internal document representation with precomputed values
 */
interface IndexedDocument {
  document: SearchDocument;
  tokens: string[];
  termFrequency: Map<string, number>;
  length: number;
}

/**
 * BM25 Search Engine implementation using Okapi BM25 ranking algorithm
 *
 * BM25 (Best Match 25) is a ranking function used by search engines to rank
 * documents by their relevance to a given search query. It's based on the
 * probabilistic retrieval framework developed in the 1970s-1980s.
 *
 * The algorithm considers:
 * - Term frequency (TF): How often a term appears in a document
 * - Inverse document frequency (IDF): How rare a term is across all documents
 * - Document length normalization: Adjusts for document length
 *
 * @example
 * ```ts
 * import { BM25SearchEngine } from '@petroglyph/search';
 *
 * const engine = new BM25SearchEngine();
 *
 * engine.indexAll([
 *   { id: 'note1', content: 'Introduction to machine learning' },
 *   { id: 'note2', content: 'Deep learning neural networks' },
 *   { id: 'note3', content: 'Machine learning algorithms and models' },
 * ]);
 *
 * const results = engine.search('machine learning');
 * // Returns note1 and note3, sorted by relevance
 * ```
 */
export class BM25SearchEngine implements ISearchEngine {
  private readonly k1: number;
  private readonly b: number;
  private documents: Map<string, IndexedDocument> = new Map();
  private documentFrequency: Map<string, number> = new Map();
  private totalDocumentLength: number = 0;
  private averageDocumentLength: number = 0;

  /**
   * Create a new BM25 search engine
   * @param options - BM25 algorithm parameters
   */
  constructor(options: BM25Options = {}) {
    this.k1 = options.k1 ?? 1.2;
    this.b = options.b ?? 0.75;
  }

  /**
   * Get the number of indexed documents
   */
  get size(): number {
    return this.documents.size;
  }

  /**
   * Index a single document
   */
  index(document: SearchDocument): void {
    // Remove existing document if it exists
    if (this.documents.has(document.id)) {
      this.remove(document.id);
    }

    // Combine title and content for indexing
    const fullText = document.title
      ? `${document.title} ${document.content}`
      : document.content;

    const tokens = tokenize(fullText);
    const termFrequency = calculateTermFrequency(tokens);

    const indexedDoc: IndexedDocument = {
      document,
      tokens,
      termFrequency,
      length: tokens.length,
    };

    // Update document frequency for each unique term
    for (const term of termFrequency.keys()) {
      this.documentFrequency.set(
        term,
        (this.documentFrequency.get(term) ?? 0) + 1
      );
    }

    // Update totals
    this.totalDocumentLength += tokens.length;
    this.documents.set(document.id, indexedDoc);
    this.updateAverageDocumentLength();
  }

  /**
   * Index multiple documents at once
   */
  indexAll(documents: SearchDocument[]): void {
    for (const doc of documents) {
      this.index(doc);
    }
  }

  /**
   * Remove a document from the index
   */
  remove(id: string): void {
    const indexedDoc = this.documents.get(id);
    if (!indexedDoc) return;

    // Update document frequency for each term
    for (const term of indexedDoc.termFrequency.keys()) {
      const currentDf = this.documentFrequency.get(term) ?? 0;
      if (currentDf <= 1) {
        this.documentFrequency.delete(term);
      } else {
        this.documentFrequency.set(term, currentDf - 1);
      }
    }

    // Update totals
    this.totalDocumentLength -= indexedDoc.length;
    this.documents.delete(id);
    this.updateAverageDocumentLength();
  }

  /**
   * Clear all documents from the index
   */
  clear(): void {
    this.documents.clear();
    this.documentFrequency.clear();
    this.totalDocumentLength = 0;
    this.averageDocumentLength = 0;
  }

  /**
   * Search for documents matching the query
   */
  search(query: string, options: SearchQueryOptions = {}): SearchResult[] {
    const { limit, minScore = 0 } = options;

    if (this.documents.size === 0) {
      return [];
    }

    const queryTokens = tokenize(query);
    if (queryTokens.length === 0) {
      return [];
    }

    const results: SearchResult[] = [];
    const N = this.documents.size;

    for (const [id, indexedDoc] of this.documents) {
      let score = 0;

      for (const term of queryTokens) {
        const tf = indexedDoc.termFrequency.get(term) ?? 0;
        if (tf === 0) continue;

        const df = this.documentFrequency.get(term) ?? 0;
        if (df === 0) continue;

        // Calculate IDF using the BM25 formula
        // IDF = ln((N - df + 0.5) / (df + 0.5) + 1)
        const idf = Math.log((N - df + 0.5) / (df + 0.5) + 1);

        // Calculate the BM25 score for this term
        // Score = IDF * (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (docLength / avgDocLength)))
        const docLength = indexedDoc.length;
        const numerator = tf * (this.k1 + 1);
        const denominator =
          tf +
          this.k1 *
            (1 - this.b + this.b * (docLength / this.averageDocumentLength));

        score += idf * (numerator / denominator);
      }

      if (score > minScore) {
        results.push({
          id,
          score,
          document: indexedDoc.document,
        });
      }
    }

    // Sort by score descending
    results.sort((a, b) => b.score - a.score);

    // Apply limit if specified
    if (limit !== undefined && limit > 0) {
      return results.slice(0, limit);
    }

    return results;
  }

  /**
   * Update the average document length
   */
  private updateAverageDocumentLength(): void {
    this.averageDocumentLength =
      this.documents.size > 0
        ? this.totalDocumentLength / this.documents.size
        : 0;
  }
}

