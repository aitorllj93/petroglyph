export type WatchModeError = {
  url: string;
  status_code: number;
  status_message: string;
  success: false;
}

export class WatchModeAPIError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public response?: WatchModeError,
  ) {
    super(message);
    this.name = 'WatchModeAPIError';
  }
}
