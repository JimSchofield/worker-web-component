// Main-thread API: defines a shell custom element that forwards everything to a Web Worker.

import type { DomCommand } from './worker/shim.ts';

let idCounter = 0;
function nextId() {
  return `wce-${idCounter++}`;
}

interface WorkerDefineOptions {
  observedAttributes?: string[];
}

export function workerDefine(
  tagName: string,
  workerUrl: URL | string,
  options: WorkerDefineOptions = {},
) {
  const worker = new Worker(workerUrl, { type: 'module' });
  const pendingCalls = new Map<string, { resolve: (v: any) => void; reject: (e: any) => void }>();
  const elementMap = new Map<string, HTMLElement>();

  // Handle messages from worker
  worker.addEventListener('message', (e: MessageEvent) => {
    const msg = e.data;
    console.log('[Main] ←', msg.type, msg);

    switch (msg.type) {
      case 'dom-update': {
        const el = elementMap.get(msg.instanceId);
        if (!el) return;
        applyCommands(el, msg.commands);
        break;
      }
      case 'call-result': {
        const pending = pendingCalls.get(msg.callId);
        if (!pending) return;
        pendingCalls.delete(msg.callId);
        if (msg.error) {
          pending.reject(new Error(msg.error));
        } else {
          pending.resolve(msg.result);
        }
        break;
      }
    }
  });

  const { observedAttributes = [] } = options;

  class ShellElement extends HTMLElement {
    static observedAttributes = observedAttributes;

    _instanceId = nextId();

    constructor() {
      super();
      elementMap.set(this._instanceId, this);

      // Collect initial attributes
      const attrs: Record<string, string> = {};
      for (const name of observedAttributes) {
        const val = this.getAttribute(name);
        if (val !== null) attrs[name] = val;
      }

      worker.postMessage({
        type: 'create',
        instanceId: this._instanceId,
        tagName,
        attrs,
      });
      console.log(`[Main] Created shell ${this._instanceId}`);
    }

    connectedCallback() {
      worker.postMessage({
        type: 'lifecycle',
        instanceId: this._instanceId,
        hook: 'connectedCallback',
        args: [],
      });
    }

    disconnectedCallback() {
      worker.postMessage({
        type: 'lifecycle',
        instanceId: this._instanceId,
        hook: 'disconnectedCallback',
        args: [],
      });
    }

    adoptedCallback() {
      worker.postMessage({
        type: 'lifecycle',
        instanceId: this._instanceId,
        hook: 'adoptedCallback',
        args: [],
      });
    }

    attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null) {
      worker.postMessage({
        type: 'lifecycle',
        instanceId: this._instanceId,
        hook: 'attributeChangedCallback',
        args: [name, oldValue, newValue],
      });
    }

    // Proxy method calls to worker
    workerCall(method: string, ...args: unknown[]): Promise<unknown> {
      const callId = `call-${idCounter++}`;
      return new Promise((resolve, reject) => {
        pendingCalls.set(callId, { resolve, reject });
        worker.postMessage({
          type: 'call',
          instanceId: this._instanceId,
          method,
          args,
          callId,
        });
      });
    }
  }

  customElements.define(tagName, ShellElement);
  console.log(`[Main] Defined shell <${tagName}>`);
  return { worker, ShellElement };
}

function applyCommands(el: HTMLElement, commands: DomCommand[]) {
  for (const cmd of commands) {
    switch (cmd.type) {
      case 'innerHTML':
        el.innerHTML = cmd.value;
        break;
      case 'textContent':
        el.textContent = cmd.value;
        break;
      case 'setAttribute':
        // Use the raw setAttribute to avoid re-triggering attributeChangedCallback loop
        HTMLElement.prototype.setAttribute.call(el, cmd.name, cmd.value);
        break;
      case 'removeAttribute':
        HTMLElement.prototype.removeAttribute.call(el, cmd.name);
        break;
      case 'classList-add':
        el.classList.add(cmd.value);
        break;
      case 'classList-remove':
        el.classList.remove(cmd.value);
        break;
    }
  }
}
