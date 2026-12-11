// The project has no Node type package; only what the test helpers call is declared.
declare module "node:fs" {
  export function readFileSync(path: string): Uint8Array;
}
