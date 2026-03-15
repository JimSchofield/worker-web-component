/// <reference lib="WebWorker" />
// Worker message dispatcher — listens for MainToWorker messages,
// manages element instances, and dispatches lifecycle/method calls.

import type { WorkerHTMLElement } from './shim.ts';
import { getRegistered } from './shim.ts';

const instances = new Map<string, WorkerHTMLElement>();

self.addEventListener('message', (e: MessageEvent) => {
  const msg = e.data;
  console.log('[Worker] ←', msg.type, msg);

  switch (msg.type) {
    case 'create': {
      const Cls = getRegistered(msg.tagName);
      if (!Cls) {
        console.error(`[Worker] No class registered for <${msg.tagName}>`);
        return;
      }
      const instance = new Cls();
      instance._instanceId = msg.instanceId;

      // Seed initial attributes (without triggering attributeChangedCallback yet)
      if (msg.attrs) {
        for (const [k, v] of Object.entries(msg.attrs)) {
          instance._attributes.set(k, v as string);
        }
      }

      instances.set(msg.instanceId, instance);
      console.log(`[Worker] Created instance ${msg.instanceId}`);
      break;
    }

    case 'lifecycle': {
      const instance = instances.get(msg.instanceId);
      if (!instance) return;

      const hook = msg.hook as string;
      const args = msg.args ?? [];

      if (hook === 'connectedCallback') {
        instance.isConnected = true;
      } else if (hook === 'disconnectedCallback') {
        instance.isConnected = false;
      } else if (hook === 'attributeChangedCallback') {
        // Sync the attribute map before calling the hook so getAttribute() returns fresh values.
        // args = [name, oldValue, newValue]
        const [attrName, , newValue] = args as [string, string | null, string | null];
        if (newValue === null) {
          instance._attributes.delete(attrName);
        } else {
          instance._attributes.set(attrName, newValue);
        }
      }

      if (typeof (instance as any)[hook] === 'function') {
        (instance as any)[hook](...args);
      }
      break;
    }

    case 'call': {
      const instance = instances.get(msg.instanceId);
      if (!instance) {
        self.postMessage({ type: 'call-result', callId: msg.callId, error: 'Instance not found' });
        return;
      }

      try {
        const result = (instance as any)[msg.method](...(msg.args ?? []));
        Promise.resolve(result).then(
          (val) => self.postMessage({ type: 'call-result', callId: msg.callId, result: val }),
          (err) => self.postMessage({ type: 'call-result', callId: msg.callId, error: String(err) }),
        );
      } catch (err) {
        self.postMessage({ type: 'call-result', callId: msg.callId, error: String(err) });
      }
      break;
    }

    case 'destroy': {
      instances.delete(msg.instanceId);
      console.log(`[Worker] Destroyed instance ${msg.instanceId}`);
      break;
    }
  }
});

console.log('[Worker] Runtime ready');
