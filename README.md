# toolrouter

SDKs, plugins and implementation guidance for integrating the tool router into
agents and frameworks.

Each plugin wraps the router's route API so a host agent can hand a task to the
router, which picks the right tool (or falls back to an agent) and fills its
arguments.

## Status

Early: the repository is being set up. Plugins will land here one per
directory.
