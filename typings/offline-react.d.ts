/**
 * Minimal stand-in for @types/react, used only by tsconfig.offline.json where the real
 * type packages are unavailable. `npm run typecheck` uses the official types instead.
 */
declare module 'react' {
  export type ReactNode = any;
  export function useState<T>(initial: T | (() => T)): [T, (v: T | ((previous: T) => T)) => void];
  export function useEffect(effect: () => void | (() => void), deps?: readonly unknown[]): void;
  export function useRef<T>(initial: T): { current: T };
  export function useRef<T>(initial: T | null): { current: T | null };
  export function useMemo<T>(factory: () => T, deps: readonly unknown[]): T;
  export function useSyncExternalStore<T>(subscribe: (onChange: () => void) => () => void, snapshot: () => T): T;
}
declare module 'react-dom/client' {
  export function createRoot(container: Element): { render(node: any): void; unmount(): void };
}
declare module 'react/jsx-runtime' {
  export namespace JSX {
    type Element = any;
    interface Props { [name: string]: any; onClick?: (e: any) => void; onChange?: (e: any) => void; onBlur?: (e: any) => void; onKeyDown?: (e: any) => void; onPointerMove?: (e: any) => void; onPointerLeave?: (e: any) => void }
    interface IntrinsicElements { [tag: string]: Props }
    interface IntrinsicAttributes { key?: string | number }
    interface ElementChildrenAttribute { children: {} }
  }
  export const jsx: any; export const jsxs: any; export const Fragment: any;
}
declare module 'katex' {
  const katex: { renderToString(tex: string, options?: Record<string, unknown>): string };
  export default katex;
}
