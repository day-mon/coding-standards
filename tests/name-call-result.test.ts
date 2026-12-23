import assert from "node:assert/strict"
import { test } from "node:test"
import { lint } from "./lint.ts"

const CODE = "day-mon(name-call-result)"

const fixtures = {
  "src/member.ts": `
export function read(make: () => { value: number }): number {
  return make().value;
}
`,
  "src/index.ts": `
export function read(make: () => { value: number }, key: 'value'): number {
  return make()[key];
}
`,
  "src/new-result.ts": `
class Box {
  value = 1;
}

export function read(): number {
  return new Box().value;
}
`,
  "src/optional-member.ts": `
export function read(make: () => { value?: number }): number | undefined {
  return make()?.value;
}
`,
  "src/optional-index.ts": `
export function read(make: () => { value?: number }, key: 'value'): number | undefined {
  return make()?.[key];
}
`,
  "src/optional-call.ts": `
export function read(make: (() => { value: number }) | undefined): number | undefined {
  return make?.()?.value;
}
`,
  "src/await.ts": `
export async function read(make: () => Promise<{ value: number }>): Promise<number> {
  return (await make()).value;
}
`,
  "src/as.ts": `
type Result = { value: number };

export function read(make: () => unknown): number {
  return (make() as Result).value;
}
`,
  "src/satisfies.ts": `
type Result = { value: number };

export function read(make: () => Result): number {
  return (make() satisfies Result).value;
}
`,
  "src/non-null.ts": `
type Result = { value: number };

export function read(make: () => Result | null): number {
  return make()!.value;
}
`,
  "src/type-assertion.ts": `
type Result = { value: number };

export function read(make: () => unknown): number {
  return (<Result>make()).value;
}
`,
  "src/await-as.ts": `
type Result = { value: number };

export async function read(make: () => Promise<unknown>): Promise<number> {
  return ((await make()) as Result).value;
}
`,
  "src/compound-assignment.ts": `
export function update(make: () => { value: number }, next: number): void {
  make().value += next;
  make().value -= next;
}
`,
  "src/nested-read.ts": `
export function read(make: () => { nested: { value: number } }): number {
  return make().nested.value;
}
`,
  "src/nested-write.ts": `
export function update(make: () => { nested: { value: number } }, next: number): void {
  make().nested.value = next;
}
`,
  "src/chain-tail.ts": `
export function read(make: () => { map(fn: (value: number) => number): { done: boolean } }): boolean {
  return make().map((value) => value + 1).done;
}
`,
  "src/read-before-call.ts": `
export function run(make: () => { nested: { run(): void } }): void {
  make().nested.run();
}
`,
  "src/destructure-source.ts": `
export function read(make: () => { nested: { value: number } }): number {
  const { value } = make().nested;
  return value;
}
`,
  "src/named.ts": `
export function read(make: () => { value: number }): number {
  const result = make();
  return result.value;
}
`,
  "src/method-chain.ts": `
export function run(
  make: () => {
    map(fn: (value: number) => number): {
      fold(fn: (value: number) => number): number;
    };
  },
): number {
  return make()
    .map((value) => value + 1)
    .fold((value) => value * 2);
}
`,
  "src/optional-method.ts": `
export function run(
  make: () => { map?: (fn: (value: number) => number) => number } | undefined,
): number | undefined {
  return make()?.map((value) => value + 1) ?? make()?.map?.((value) => value + 2);
}
`,
  "src/write-only.ts": `
export function assign(make: () => { value: number }, next: number): void {
  make().value = next;
  make()['value'] = next;
}

export function assignPatterns(make: () => { value: number }, source: { value: number }): number {
  ({ value: make().value } = source);
  [make().value] = [1];
  return source.value;
}
`,
  "src/delete.ts": `
export function remove(make: () => { value?: number }, key: 'value'): boolean {
  return delete make().value && delete make()[key] && delete make()?.value;
}
`,
  "src/destructuring.ts": `
export function unpack(
  make: () => { value: number; count: number },
  makeRow: () => [number, number],
): number {
  const { value, count: renamed } = make();
  const [first] = makeRow();
  return value + renamed + first;
}
`,
  "src/new-method.ts": `
class Box {
  get(): number {
    return 1;
  }
}

export function read(): number {
  return new Box().get();
}
`,
  "src/for-of-write.ts": `
export function count(make: () => { value: number }, rows: number[]): number {
  let count = 0;
  for (make().value of rows) {
    count += 1;
  }
  return count;
}
`,
  "src/tagged-property.ts": `
type Tag = (parts: readonly string[]) => { field: number };

export function read(tag: Tag): number {
  return tag\`example\`.field;
}
`,
  "src/tagged-index.ts": `
type Tag = (parts: readonly string[]) => [number];

export function read(tag: Tag): number {
  return tag\`example\`[0];
}
`,
  "src/tagged-allowed.ts": `
type Result = {
  field: number;
  map(fn: (value: number) => number): { count: number };
};
type Tag = (parts: readonly string[]) => Result;

export function read(get: () => { tag: Tag }, tag: Tag): number {
  const named = tag\`example\`;
  const chained = get().tag\`example\`;
  const mapped = tag\`example\`.map((value) => value + 1);
  return named.field + chained.field + mapped.count;
}
`,
}

const results = lint("base", fixtures)

await test("reports a property read on a call result", () => {
  assert.deepEqual(results["src/member.ts"], [CODE])
})

await test("reports an index read on a call result", () => {
  assert.deepEqual(results["src/index.ts"], [CODE])
})

await test("reports a property read on a new result", () => {
  assert.deepEqual(results["src/new-result.ts"], [CODE])
})

await test("reports optional property and index reads", () => {
  assert.deepEqual(results["src/optional-member.ts"], [CODE])
  assert.deepEqual(results["src/optional-index.ts"], [CODE])
})

await test("reports a property read on an optional call result", () => {
  assert.deepEqual(results["src/optional-call.ts"], [CODE])
})

await test("reports a property read on an awaited call result", () => {
  assert.deepEqual(results["src/await.ts"], [CODE])
})

await test("reports reads through TypeScript wrappers", () => {
  assert.deepEqual(results["src/as.ts"], [CODE])
  assert.deepEqual(results["src/satisfies.ts"], [CODE])
  assert.deepEqual(results["src/non-null.ts"], [CODE])
  assert.deepEqual(results["src/type-assertion.ts"], [CODE])
  assert.deepEqual(results["src/await-as.ts"], [CODE])
})

await test("compound assignments still read the property", () => {
  assert.deepEqual(results["src/compound-assignment.ts"], [CODE, CODE])
})

await test("reports only the direct read in a nested access", () => {
  assert.deepEqual(results["src/nested-read.ts"], [CODE])
})

await test("reports a read needed to write a nested property", () => {
  assert.deepEqual(results["src/nested-write.ts"], [CODE])
})

await test("reports a property read at the end of a method chain", () => {
  assert.deepEqual(results["src/chain-tail.ts"], [CODE])
})

await test("reports a property read before invoking a method on it", () => {
  assert.deepEqual(results["src/read-before-call.ts"], [CODE])
})

await test("reports a direct read used as a destructuring source", () => {
  assert.deepEqual(results["src/destructure-source.ts"], [CODE])
})

await test("allows reading from a named result", () => {
  assert.deepEqual(results["src/named.ts"], [])
})

await test("allows method chaining and optional method invocations", () => {
  assert.deepEqual(results["src/method-chain.ts"], [])
  assert.deepEqual(results["src/optional-method.ts"], [])
})

await test("allows write-only assignment targets", () => {
  assert.deepEqual(results["src/write-only.ts"], [])
})

await test("allows deletes", () => {
  assert.deepEqual(results["src/delete.ts"], [])
})

await test("allows destructuring with named bindings", () => {
  assert.deepEqual(results["src/destructuring.ts"], [])
})

await test("allows method calls on a new result", () => {
  assert.deepEqual(results["src/new-method.ts"], [])
})

await test("allows write-only loop targets", () => {
  assert.deepEqual(results["src/for-of-write.ts"], [])
})

await test("reports property and index reads on tagged template results", () => {
  assert.deepEqual(results["src/tagged-property.ts"], [CODE])
  assert.deepEqual(results["src/tagged-index.ts"], [CODE])
})

await test("allows named, chained, and invoked tagged template results", () => {
  assert.deepEqual(results["src/tagged-allowed.ts"], [])
})
