"""A mock personal-assistant world: 14 tools, plain functions with type hints. Shared by the live and offline tests."""
from typing import Dict, List

CALLS: List[str] = []


def _rec(name):
    CALLS.append(name)


def get_weather(city: str) -> str:
    """Get the current weather for a city."""
    _rec("get_weather")
    return f"It is 18C and sunny in {city}."


def get_forecast(city: str, days: int = 3) -> str:
    """Get the multi-day weather forecast for a city."""
    _rec("get_forecast")
    return f"{days}-day forecast for {city}: sunny, cloudy, rain."


def send_email(to: str, subject: str, body: str) -> str:
    """Send an email to a recipient with a subject and a body."""
    _rec("send_email")
    return f"Email sent to {to}."


def search_emails(query: str) -> str:
    """Search the inbox for emails matching a query."""
    _rec("search_emails")
    return "2 emails found."


def create_calendar_event(title: str, start: str, duration_minutes: int = 30) -> str:
    """Create a calendar event with a title, a start time and a duration."""
    _rec("create_calendar_event")
    return f"Event '{title}' created at {start}."


def list_calendar_events(date: str) -> str:
    """List the calendar events on a date (YYYY-MM-DD)."""
    _rec("list_calendar_events")
    return "No events."


def create_task(title: str, due: str = "") -> str:
    """Add a task to the to-do list with a title and an optional due date."""
    _rec("create_task")
    return f"Task '{title}' added."


def list_tasks(status: str = "open") -> str:
    """List the tasks on the to-do list, filtered by status (open or done)."""
    _rec("list_tasks")
    return "1. Buy milk"


def search_web(query: str) -> str:
    """Search the web and return the top results for a query."""
    _rec("search_web")
    return f"Top result for {query}."


def translate_text(text: str, target_language: str) -> str:
    """Translate text into a target language."""
    _rec("translate_text")
    return f"[{target_language}] {text}"


def convert_currency(amount: float, from_currency: str, to_currency: str) -> str:
    """Convert an amount of money between two currencies."""
    _rec("convert_currency")
    return f"{amount} {from_currency} = {amount * 1.1:.2f} {to_currency}"


def get_stock_price(symbol: str) -> str:
    """Get the latest stock price for a ticker symbol."""
    _rec("get_stock_price")
    return f"{symbol} trades at 123.45."


def set_reminder(message: str, when: str) -> str:
    """Set a reminder with a message at a given time."""
    _rec("set_reminder")
    return f"Reminder set for {when}."


def play_music(query: str) -> str:
    """Play a song, album or playlist by name."""
    _rec("play_music")
    return f"Playing {query}."


TOOLS = [get_weather, get_forecast, send_email, search_emails, create_calendar_event, list_calendar_events, create_task,
         list_tasks, search_web, translate_text, convert_currency, get_stock_price, set_reminder, play_music]
KINDS: Dict[str, str] = {"send_email": "write", "create_calendar_event": "write", "create_task": "write",
                         "set_reminder": "write", "play_music": "write"}
WEATHER_DECISION = {"decision": "call", "tool": "get_weather", "args": {"city": "Paris"}, "kind": "read"}
