# Infrastructure

Concrete adapters for persistence, external services, and framework-bound I/O belong here. Adapters implement application/domain-facing ports; domain code must never import this layer.

`geography/world-atlas-topology.ts` validates the bundled TopoJSON and converts its country object to map features. `geography/legacy-country-reference.ts` validates the generated unverified import data. No database, authentication, or backend adapter is introduced.
