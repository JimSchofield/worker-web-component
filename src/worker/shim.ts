/// <reference lib="WebWorker" />
// Minimal HTMLElement shim that runs inside a Web Worker.
// DOM mutations are buffered as commands and flushed to the main thread per microtask.

export type DomCommand =
  | { type: 'innerHTML'; value: string }
  | { type: 'textContent'; value: string }
  | { type: 'setAttribute'; name: string; value: string }
  | { type: 'removeAttribute'; name: string }
  | { type: 'classList-add'; value: string }
  | { type: 'classList-remove'; value: string };

export class WorkerHTMLElement {
  _instanceId = '';
  _attributes: Map<string, string> = new Map();
  _commandBuffer: DomCommand[] = [];
  _flushScheduled = false;
  isConnected = false;

  getAttribute(name: string): string | null {
    return this._attributes.get(name) ?? null;
  }

  setAttribute(name: string, value: string) {
    const old = this._attributes.get(name) ?? null;
    this._attributes.set(name, value);
    this._bufferCommand({ type: 'setAttribute', name, value });

    // Mirror attributeChangedCallback behavior
    if (typeof (this as any).attributeChangedCallback === 'function') {
      const observed = (this.constructor as any).observedAttributes;
      if (observed?.includes(name)) {
        (this as any).attributeChangedCallback(name, old, value);
      }
    }
  }

  removeAttribute(name: string) {
    const old = this._attributes.get(name) ?? null;
    this._attributes.delete(name);
    this._bufferCommand({ type: 'removeAttribute', name });

    if (typeof (this as any).attributeChangedCallback === 'function') {
      const observed = (this.constructor as any).observedAttributes;
      if (observed?.includes(name)) {
        (this as any).attributeChangedCallback(name, old, null);
      }
    }
  }

  get innerHTML(): string {
    return ''; // write-only in worker context
  }

  set innerHTML(value: string) {
    this._bufferCommand({ type: 'innerHTML', value });
  }

  get textContent(): string {
    return ''; // write-only in worker context
  }

  set textContent(value: string) {
    this._bufferCommand({ type: 'textContent', value });
  }

  get classList() {
    const self = this;
    return {
      add(cls: string) { self._bufferCommand({ type: 'classList-add', value: cls }); },
      remove(cls: string) { self._bufferCommand({ type: 'classList-remove', value: cls }); },
    };
  }

  _bufferCommand(cmd: DomCommand) {
    this._commandBuffer.push(cmd);
    if (!this._flushScheduled) {
      this._flushScheduled = true;
      queueMicrotask(() => this._flush());
    }
  }

  _flush() {
    if (this._commandBuffer.length === 0) {
      this._flushScheduled = false;
      return;
    }
    const commands = this._commandBuffer;
    this._commandBuffer = [];
    this._flushScheduled = false;

    self.postMessage({
      type: 'dom-update',
      instanceId: this._instanceId,
      commands,
    });
  }
}

// Registry for worker-side element classes
const registry = new Map<string, typeof WorkerHTMLElement>();

export function register(tagName: string, cls: typeof WorkerHTMLElement) {
  registry.set(tagName, cls);
}

export function getRegistered(tagName: string): typeof WorkerHTMLElement | undefined {
  return registry.get(tagName);
}
