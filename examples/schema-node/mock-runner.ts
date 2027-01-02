/**
 * Lightweight zero-dependency mock runner for the Schema Node example.
 * Emits EventTarget events: start, nodestart, nodeend, output, end.
 */
export class MockRunner extends EventTarget {
  config: Record<string, unknown>;
  private _running = false;

  constructor(config: Record<string, unknown> = {}) {
    super();
    this.config = config;
  }

  running(): boolean {
    return this._running;
  }

  async run(_inputs?: Record<string, unknown>): Promise<boolean> {
    this._running = true;
    this.dispatchEvent(
      new CustomEvent('start', {detail: {timestamp: Date.now()}}),
    );

    await this._simulateNode('prompt', 'working', 500);
    await this._simulateNode('prompt', 'succeeded', 0, {prompt: 'Hello'});

    await this._simulateNode('gemini', 'working', 1500);
    this.dispatchEvent(
      new CustomEvent('output', {
        detail: {
          data: {
            node: {id: 'gemini'},
            outputs: {response: 'Hello from Gemini!'},
          },
        },
      }),
    );
    await this._simulateNode('gemini', 'succeeded', 0);

    await this._simulateNode('output', 'working', 500);
    this.dispatchEvent(
      new CustomEvent('output', {
        detail: {
          data: {
            node: {id: 'output'},
            outputs: {result: 'Hello from Gemini!'},
          },
        },
      }),
    );
    await this._simulateNode('output', 'succeeded', 0);

    this.dispatchEvent(
      new CustomEvent('end', {detail: {timestamp: Date.now()}}),
    );
    this._running = false;
    return true;
  }

  async stop(): Promise<void> {
    this._running = false;
  }

  private async _simulateNode(
    id: string,
    state: string,
    delay: number,
    outputs?: unknown,
  ) {
    if (state === 'working') {
      this.dispatchEvent(
        new CustomEvent('nodestart', {
          detail: {data: {node: {id}, timestamp: Date.now()}},
        }),
      );
    } else if (state === 'succeeded') {
      this.dispatchEvent(
        new CustomEvent('nodeend', {
          detail: {data: {node: {id}, outputs, timestamp: Date.now()}},
        }),
      );
    }

    if (delay) await new Promise((r) => setTimeout(r, delay));
  }
}
