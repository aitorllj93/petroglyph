import type { Configuration, Spec } from "@segha/watchmode/api";
import type {
  IdMapping,
  StreamingSources,
  TitleStreamingSources,
 } from "@segha/watchmode";

import { WatchModeAPIError, WatchModeError } from "./error";

export class WatchModeClient {
  private apiKey: string;
  private baseUrl: Spec['baseUrl'] = 'https://api.watchmode.com/v1';
  private datasetsBaseUrl: Spec['datasetsBaseUrl'] = 'https://api.watchmode.com/datasets';

  constructor(config: Configuration) {
    this.apiKey = config.apiKey;

    if (!this.apiKey) {
      throw new Error('WatchMode API key is required');
    }
  }

  async getTitleIdMap(): Promise<IdMapping> {
    return this.request<IdMapping>('/title_id_map.csv', {}, 'csv');
  }

  async getStreamingServices(regions?: string[], types?: string[]): Promise<StreamingSources> {
    return this.request<StreamingSources /*, StreamingSourcesParameters */>('/sources', {
      regions: regions?.join(','),
      types: types?.join(','),
    });
  }

  async getTitleStreamingSources(titleId: string, regions?: string[]): Promise<TitleStreamingSources> {
    return this.request<TitleStreamingSources /*, TitleStreamingSourcesParameters */>('/title/' + titleId + '/sources', {
      regions: regions?.join(','),
    });
  }

  private async request<T, TQ extends Record<string, string | number | boolean | undefined> = Record<string, string | number | boolean | undefined>>(
    endpoint: string,
    params: TQ = {} as TQ,
    format: 'json' | 'csv' = 'json'
  ): Promise<T> {
    const url = new URL(`${format === 'json' ? this.baseUrl : this.datasetsBaseUrl}${endpoint}`);

    url.searchParams.append('apiKey', this.apiKey);

    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) {
        url.searchParams.append(key, String(value));
      }
    }

    try {
      const response = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData: WatchModeError = await response.json().catch(() => ({
          status_code: response.status,
          status_message: response.statusText,
          success: false as const,
        }));

        throw new WatchModeAPIError(
          errorData.status_message || `An error occurred`,
          errorData.status_code,
          {
            ...errorData,
            url: url.toString(),
          } as WatchModeError
        );
      }

      if (format === 'json') {
        return await response.json() as T;
      }

      const text = await response.text();

      return this.parseCSV(text) as T;
    } catch (error) {
      if (error instanceof WatchModeAPIError) {
        throw error;
      }

      throw new WatchModeAPIError(
        error instanceof Error ? error.message : 'Network error occurred',
        0
      );
    }
  }

  private parseCSV<T extends Record<string, string>>(text: string): T[] {
    // normalise line breaks
    const normalizedText = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

    const lines = normalizedText.split("\n");

    if (lines.length === 0) {
      return [];
    }

    const headers = lines[0]?.split(",") ?? [];

    return lines.slice(1).map((line) => {
      const values = line.split(",");
      const obj: T = {} as T;

      for (let i = 0; i < headers.length; i++) {
        obj[headers[i] as keyof T] = values[i]?.replace(/^"|"$/g, '') as T[keyof T];
      }

      return obj;
    });
  }
}
