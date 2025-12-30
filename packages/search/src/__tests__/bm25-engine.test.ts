import { describe, it, expect, beforeEach } from 'bun:test';
import { BM25SearchEngine } from '../bm25-engine';
import type { SearchDocument } from '../types';

describe('BM25SearchEngine', () => {
  let engine: BM25SearchEngine;

  beforeEach(() => {
    engine = new BM25SearchEngine();
  });

  describe('indexing', () => {
    it('should index a single document', () => {
      engine.index({ id: 'doc1', content: 'hello world' });
      expect(engine.size).toBe(1);
    });

    it('should index multiple documents', () => {
      engine.indexAll([
        { id: 'doc1', content: 'hello world' },
        { id: 'doc2', content: 'goodbye world' },
        { id: 'doc3', content: 'hello again' },
      ]);
      expect(engine.size).toBe(3);
    });

    it('should replace document when indexing with same id', () => {
      engine.index({ id: 'doc1', content: 'original content' });
      engine.index({ id: 'doc1', content: 'updated content' });
      expect(engine.size).toBe(1);

      const results = engine.search('updated');
      expect(results.length).toBe(1);
      expect(results[0]!.document.content).toBe('updated content');
    });

    it('should include title in indexing', () => {
      engine.index({ id: 'doc1', title: 'Important Note', content: 'some text' });

      const results = engine.search('important');
      expect(results.length).toBe(1);
      expect(results[0]!.id).toBe('doc1');
    });
  });

  describe('removal', () => {
    it('should remove a document', () => {
      engine.indexAll([
        { id: 'doc1', content: 'hello world' },
        { id: 'doc2', content: 'goodbye world' },
      ]);

      engine.remove('doc1');
      expect(engine.size).toBe(1);

      const results = engine.search('hello');
      expect(results.length).toBe(0);
    });

    it('should handle removing non-existent document', () => {
      engine.index({ id: 'doc1', content: 'hello world' });
      engine.remove('non-existent');
      expect(engine.size).toBe(1);
    });

    it('should clear all documents', () => {
      engine.indexAll([
        { id: 'doc1', content: 'hello world' },
        { id: 'doc2', content: 'goodbye world' },
      ]);

      engine.clear();
      expect(engine.size).toBe(0);

      const results = engine.search('world');
      expect(results.length).toBe(0);
    });
  });

  describe('searching', () => {
    const documents: SearchDocument[] = [
      { id: 'ml-intro', content: 'Introduction to machine learning algorithms' },
      { id: 'dl-neural', content: 'Deep learning and neural networks' },
      { id: 'ml-models', content: 'Machine learning models and training' },
      { id: 'nlp-basics', content: 'Natural language processing basics' },
      { id: 'ml-advanced', content: 'Advanced machine learning techniques for data science' },
    ];

    beforeEach(() => {
      engine.indexAll(documents);
    });

    it('should return empty array for empty index', () => {
      const emptyEngine = new BM25SearchEngine();
      const results = emptyEngine.search('hello');
      expect(results).toEqual([]);
    });

    it('should return empty array for empty query', () => {
      const results = engine.search('');
      expect(results).toEqual([]);
    });

    it('should return empty array for query with only punctuation', () => {
      const results = engine.search('...');
      expect(results).toEqual([]);
    });

    it('should find documents containing search term', () => {
      const results = engine.search('machine learning');
      // BM25 finds documents with any of the query terms
      // 'learning' appears in ml-intro, dl-neural, ml-models, ml-advanced
      expect(results.length).toBeGreaterThanOrEqual(3);
      expect(results.map((r) => r.id)).toContain('ml-intro');
      expect(results.map((r) => r.id)).toContain('ml-models');
      expect(results.map((r) => r.id)).toContain('ml-advanced');
    });

    it('should rank documents by relevance', () => {
      const results = engine.search('machine learning');

      // All machine learning documents should have positive scores
      for (const result of results) {
        expect(result.score).toBeGreaterThan(0);
      }

      // Results should be sorted by score descending
      for (let i = 1; i < results.length; i++) {
        expect(results[i - 1]!.score).toBeGreaterThanOrEqual(results[i]!.score);
      }
    });

    it('should be case insensitive', () => {
      const resultsLower = engine.search('machine');
      const resultsUpper = engine.search('MACHINE');
      const resultsMixed = engine.search('MaChInE');

      expect(resultsLower.length).toBe(resultsMixed.length);
      expect(resultsUpper.length).toBe(resultsMixed.length);
    });

    it('should apply limit option', () => {
      const results = engine.search('learning', { limit: 2 });
      expect(results.length).toBe(2);
    });

    it('should apply minScore option', () => {
      const allResults = engine.search('learning');
      const lastResult = allResults[allResults.length - 1];
      expect(lastResult).toBeDefined();
      const minScore = lastResult!.score + 0.01;

      const filteredResults = engine.search('learning', { minScore });
      expect(filteredResults.length).toBeLessThan(allResults.length);

      for (const result of filteredResults) {
        expect(result.score).toBeGreaterThan(minScore);
      }
    });

    it('should return document in result', () => {
      const results = engine.search('neural');
      expect(results.length).toBe(1);
      expect(results[0]!.document.id).toBe('dl-neural');
      expect(results[0]!.document.content).toBe('Deep learning and neural networks');
    });

    it('should handle single character tokens by filtering them', () => {
      const customEngine = new BM25SearchEngine();
      customEngine.index({ id: 'doc1', content: 'a b c word' });

      // Single character tokens should be filtered
      const results = customEngine.search('a');
      expect(results.length).toBe(0);

      // Multi-character tokens should work
      const wordResults = customEngine.search('word');
      expect(wordResults.length).toBe(1);
    });
  });

  describe('BM25 parameters', () => {
    it('should accept custom k1 parameter', () => {
      const engine1 = new BM25SearchEngine({ k1: 1.2 });
      const engine2 = new BM25SearchEngine({ k1: 2.0 });

      const docs: SearchDocument[] = [
        { id: 'doc1', content: 'test test test' },
        { id: 'doc2', content: 'test document' },
      ];

      engine1.indexAll(docs);
      engine2.indexAll(docs);

      const results1 = engine1.search('test');
      const results2 = engine2.search('test');

      // Different k1 values should produce different relative scores
      // Both should still rank doc1 (more "test"s) higher
      expect(results1[0]!.id).toBe('doc1');
      expect(results2[0]!.id).toBe('doc1');
    });

    it('should accept custom b parameter', () => {
      const engine1 = new BM25SearchEngine({ b: 0.0 }); // No length normalization
      const engine2 = new BM25SearchEngine({ b: 1.0 }); // Full length normalization

      const docs: SearchDocument[] = [
        { id: 'short', content: 'machine learning' },
        { id: 'long', content: 'machine learning is a subset of artificial intelligence that enables systems to learn and improve from experience' },
      ];

      engine1.indexAll(docs);
      engine2.indexAll(docs);

      const results1 = engine1.search('machine learning');
      const results2 = engine2.search('machine learning');

      // With b=0 (no length normalization), longer doc might score similar
      // With b=1 (full normalization), shorter doc should be boosted more
      expect(results1.length).toBe(2);
      expect(results2.length).toBe(2);
    });
  });

  describe('edge cases', () => {
    it('should handle documents with only stopword-like content', () => {
      engine.index({ id: 'doc1', content: 'the an is of' });
      // These are still indexed as tokens > 1 char
      const results = engine.search('the');
      expect(results.length).toBe(1);
    });

    it('should handle special characters in content', () => {
      engine.index({ id: 'doc1', content: 'hello-world foo_bar baz.qux' });

      const results = engine.search('hello');
      expect(results.length).toBe(1);
    });

    it('should handle unicode content', () => {
      engine.index({ id: 'doc1', content: 'café résumé naïve' });

      const results = engine.search('café');
      expect(results.length).toBe(1);
    });

    it('should handle very long documents', () => {
      const longContent = 'word '.repeat(10000) + 'unique';
      engine.index({ id: 'doc1', content: longContent });

      const results = engine.search('unique');
      expect(results.length).toBe(1);
    });

    it('should handle queries with no matching documents', () => {
      engine.indexAll([
        { id: 'doc1', content: 'hello world' },
        { id: 'doc2', content: 'goodbye world' },
      ]);

      const results = engine.search('javascript typescript');
      expect(results.length).toBe(0);
    });
  });
});

