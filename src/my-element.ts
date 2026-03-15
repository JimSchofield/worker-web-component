export class MyElement extends HTMLElement {
  static observedAttributes = ["name"];

  connectedCallback() {
    console.log("[RAW] connectedCallback");
    this.render();
  }

  disconnectedCallback() {
    console.log("[RAW] disconnectedCallback");
  }

  attributeChangedCallback(
    name: string,
    oldValue: string | null,
    newValue: string | null,
  ) {
    console.log(
      `[RAW] attributeChangedCallback: ${name} "${oldValue}" → "${newValue}"`,
    );
    if (this.isConnected) this.render();
  }

  private render() {
    const name = this.getAttribute("name") ?? "nobody";
    this.innerHTML = `<p>Hello, <strong>${name}</strong>!</p>`;
  }
}
