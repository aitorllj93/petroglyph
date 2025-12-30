/**
 * A document to be indexed for search
 */
export interface SearchDocument {
  /** Unique identifier for the document (typically the note path) */
  id: string;
  /** The text content to index and search */
  content: string;
  /** Optional title for the document */
  title?: string;
}

/**
 * A search result with relevance score
 */
export interface SearchResult {
  /** Document identifier */
  id: string;
  /** BM25 relevance score */
  score: number;
  /** Matching document */
  document: SearchDocument;
}

/**
 * Options for search queries
 */
export interface SearchQueryOptions {
  /** Maximum number of results to return */
  limit?: number;
  /** Minimum score threshold (results below this score are filtered out) */
  minScore?: number;
}

/**
 * BM25 algorithm parameters
 */
export interface BM25Options {
  /**
   * Term frequency saturation parameter.
   * Controls how much influence term frequency has on the score.
   * Higher values mean term frequency has more impact.
   * @default 1.2
   */
  k1?: number;
  /**
   * Length normalization parameter.
   * Controls how much document length affects the score.
   * 0 = no length normalization, 1 = full length normalization.
   * @default 0.75
   */
  b?: number;
}

/**
 * Search engine interface for indexing and searching documents
 */
export interface ISearchEngine {
  /**
   * Index a single document
   * @param document - The document to index
   */
  index(document: SearchDocument): void;

  /**
   * Index multiple documents at once
   * @param documents - The documents to index
   */
  indexAll(documents: SearchDocument[]): void;

  /**
   * Remove a document from the index
   * @param id - The document ID to remove
   */
  remove(id: string): void;

  /**
   * Clear all documents from the index
   */
  clear(): void;

  /**
   * Search for documents matching the query
   * @param query - The search query
   * @param options - Search options
   * @returns Array of search results sorted by relevance score (descending)
   */
  search(query: string, options?: SearchQueryOptions): SearchResult[];

  /**
   * Get the number of indexed documents
   */
  readonly size: number;
}

