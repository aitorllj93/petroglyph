/**
 * Base error class for all SSR-related errors
 */
export class RenderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RenderError';
    // Maintains proper stack trace for where our error was thrown (only available on V8)
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
  }
}

/**
 * Error thrown when content is invalid or cannot be processed
 */
export class InvalidContentError extends RenderError {
  constructor(
    message: string,
    public readonly content?: string
  ) {
    super(message);
    this.name = 'InvalidContentError';
  }
}

/**
 * Error thrown when frontmatter parsing fails
 */
export class FrontmatterParseError extends RenderError {
  constructor(
    message: string,
    public readonly rawFrontmatter?: string,
    public readonly cause: Error | undefined = undefined
  ) {
    super(message);
    this.name = 'FrontmatterParseError';
  }
}

/**
 * Error thrown when render options are invalid
 */
export class InvalidOptionsError extends RenderError {
  constructor(
    message: string,
    public readonly optionName?: string
  ) {
    super(message);
    this.name = 'InvalidOptionsError';
  }
}

