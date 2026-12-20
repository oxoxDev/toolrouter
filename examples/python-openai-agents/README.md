# OpenAI Agents SDK (Python) + ToolRouter (Python)

`main.py` gives a OpenAI Agents SDK (Python) agent two tools through the router: the model sees `route_task` and `find_tools`
instead of the tool definitions, ToolRouter picks the tool and fills its arguments, and your code runs it.

```sh
pip install "tinyhumansai-toolrouter[openai-agents]"
export TOOLROUTER_API_KEY=trk_...   # https://toolrouter.tinyhumans.ai/dashboard
export OPENAI_API_KEY=...
python main.py "What's the weather in Paris?"
```

It prints the answer and the savings tally (est.). See [`python/`](../../python) and the
[docs page](https://toolrouter.tinyhumans.ai/docs/OpenAI-Agents-Python).
