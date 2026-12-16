# 0002 TypeScript 7 for the compiler, TypeScript 6.0 for linting

Context: TypeScript 7.0.2 is the latest release but no longer ships the classic compiler API.
typescript-eslint 8.74.0 declares support for `typescript >=4.8.4 <6.1.0`.

Decision: `tsc` (typecheck) runs on 7.0.2. `packages/config` depends on typescript 6.0.3, used only by
typescript-eslint. The two never meet because pnpm resolves each package's own dependency.

Revisit: when typescript-eslint supports TypeScript 7, remove the 6.0.3 dependency.
