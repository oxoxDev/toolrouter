"""ToolRouter: route a task in plain words to the one tool call that does it."""

from .client import (
    DEFAULT_BASE_URL,
    VERSION,
    Decision,
    RouterSession,
    ToolRouter,
    ToolRouterError,
    resolve_base_url,
)
from .savings import (Hidden, RoutedToolset, RouterToolSpec, SavingsTally, callable_to_hidden, estimate_tokens,
                      format_pct, format_report, pct_saved, to_hidden)

__all__ = [
    "DEFAULT_BASE_URL",
    "VERSION",
    "Decision",
    "Hidden",
    "RoutedToolset",
    "RouterSession",
    "RouterToolSpec",
    "SavingsTally",
    "ToolRouter",
    "ToolRouterError",
    "callable_to_hidden",
    "estimate_tokens",
    "format_pct",
    "format_report",
    "pct_saved",
    "to_hidden",
    "resolve_base_url",
]
