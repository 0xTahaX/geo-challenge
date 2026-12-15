# UI

React presentation components belong here. They may consume application-facing interfaces and render domain values, but should not own persistence or geography rules. Next.js route entry points live in `src/app` and compose application/infrastructure adapters with UI components.

`game-map.tsx` renders prepared features and emits a selection event. It owns projection, SVG interactions, focus, zoom/pan state, and loading/error presentation; it does not load data or decide country facts.
