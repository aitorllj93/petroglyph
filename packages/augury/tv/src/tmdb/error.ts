
export type TMDBError = {
  status_code: number;
  status_message: string;
  success: false;
}

export class TMDBAPIError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public response?: TMDBError,
  ) {
    super(message);
    this.name = 'TMDBAPIError';
  }
}
