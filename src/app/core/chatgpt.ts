import { Injectable, signal } from '@angular/core';
import { Dataset, Profile, parseImport } from './data';

export interface BridgeStatus {
  enabled: boolean;
  profiles: Profile[];
  lastToolAt: string | null;
  pending: number;
}
export interface IncomingRecord {
  key: string;
  version: number;
  payload: Dataset;
  received_at: string;
}
@Injectable({ providedIn: 'root' })
export class ChatgptBridge {
  status = signal<BridgeStatus | null>(null);
  items = signal<IncomingRecord[]>([]);
  async request<T>(path: string, body?: unknown): Promise<T> {
    let response: Response;
    try {
      response = await fetch('/api/chatgpt/' + path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: {
          'X-REPTRX-Client': '1',
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      throw new Error('No se pudo contactar con el puente local. Comprueba que esté encendido.');
    }
    if (!response.headers.get('content-type')?.includes('application/json'))
      throw new Error(
        'El puente no está disponible en esta dirección. Abre REPTRX en localhost con el servicio iniciado.',
      );
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? 'No se pudo completar la conexión.');
    return result;
  }
  async refresh() {
    const [status, inbox] = await Promise.all([
      this.request<BridgeStatus>('status'),
      this.request<{ items: IncomingRecord[] }>('inbox'),
    ]);
    this.items.set(
      inbox.items.map((item) => ({ ...item, payload: parseImport(JSON.stringify(item.payload)) })),
    );
    this.status.set(status);
  }
  async enable(profiles: Profile[]) {
    this.status.set(await this.request<BridgeStatus>('enable', { profiles }));
  }
  async disable() {
    this.status.set(await this.request<BridgeStatus>('disable', {}));
  }
  async acknowledge(record: IncomingRecord) {
    await this.request('ack', { key: record.key, version: record.version });
  }
}
