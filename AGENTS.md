# Working agreement

## Project map

- `src/domain/graph`: transport- and UI-independent types, reducer, and selectors.
- `src/layout`: ELK layout boundary and shared node dimensions.
- `src/transport`: event-source contract and mock streaming adapter.
- `src/components/graph`: React Flow rendering only.
- `src/components/dashboard`: application shell and dashboard chrome.
- `src/features/processGraph`: graph lifecycle orchestration and derived view state.
- `src/data` and `src/test`: demo fixtures and test setup.

## Required checks

Run `npm run lint`, `npm run typecheck`, `npm run test`, and `npm run build` before handing off changes.

Keep TypeScript strict: do not add `any`, broad casts, or in-place state mutation. Keep transport, domain state, layout, and rendering separate. Layout work must be triggered by topology changes, not execution-only events. Add or update pure reducer/selector tests whenever domain behaviour changes.

Do not add a major dependency without documenting why the existing stack is insufficient.

## Definition of done

A change is complete when behaviour is tested, all four checks pass, no build/coverage/secrets are tracked, and relevant architecture or usage notes are updated.
