const LIFECYCLE_HOOKS = [
  'connectedCallback',
  'disconnectedCallback',
  'adoptedCallback',
  'attributeChangedCallback',
] as const;

type LifecycleHook = (typeof LIFECYCLE_HOOKS)[number];
type HookInterceptor = (hookName: LifecycleHook, args: unknown[]) => void;

/**
 * Wraps a custom element class in a Proxy that intercepts all lifecycle hooks.
 * Creates a subclass and monkey-patches its lifecycle methods with
 * before/after interceptors, then proxies the constructor.
 */
export function createProxiedElement<T extends CustomElementConstructor>(
  ElementClass: T,
  before?: HookInterceptor,
  after?: HookInterceptor,
): T {
  class Subclass extends (ElementClass as CustomElementConstructor) {}

  // Copy static fields the browser needs (e.g. observedAttributes)
  if ('observedAttributes' in ElementClass) {
    Object.defineProperty(Subclass, 'observedAttributes', {
      get: () => (ElementClass as any).observedAttributes,
    });
  }

  // Wrap each lifecycle method on the subclass prototype
  for (const hook of LIFECYCLE_HOOKS) {
    const original = ElementClass.prototype[hook];
    if (typeof original === 'function') {
      Subclass.prototype[hook] = function (this: HTMLElement, ...args: unknown[]) {
        before?.(hook, args);
        const result = original.apply(this, args);
        after?.(hook, args);
        return result;
      };
    }
  }

  // Proxy the constructor to log instantiation
  return new Proxy(Subclass, {
    construct(target, args, newTarget) {
      console.log(`[PROXY] constructing <${ElementClass.name}>`);
      return Reflect.construct(target, args, newTarget);
    },
  }) as unknown as T;
}
