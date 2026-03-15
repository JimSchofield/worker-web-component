// Example custom element that runs entirely in a Web Worker.
// Same shape as a normal custom element, but extends WorkerHTMLElement.

import { WorkerHTMLElement, register } from './shim.ts';
import './runtime.ts'; // boot the message dispatcher

class MyElement extends WorkerHTMLElement {
  static observedAttributes = ['name'];

  connectedCallback() {
    console.log('[Worker:MyElement] connectedCallback');
    this.render();
  }

  disconnectedCallback() {
    console.log('[Worker:MyElement] disconnectedCallback');
  }

  adoptedCallback() {
    console.log('[Worker:MyElement] adoptedCallback');
  }

  attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null) {
    console.log(`[Worker:MyElement] attributeChangedCallback: ${name} "${oldValue}" → "${newValue}"`);
    if (this.isConnected) this.render();
  }

  private render() {
    const name = this.getAttribute('name') ?? 'nobody';
    this.innerHTML = `<p>Hello, <strong>${name}</strong>!</p>`;
  }
}

register('my-element', MyElement);
console.log('[Worker:MyElement] Registered');
