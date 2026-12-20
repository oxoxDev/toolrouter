/**
 * A small realistic tool set for tests: a personal-assistant catalog of plain JSON-Schema tools with
 * mock implementations that record their calls. Each framework test turns these into its own tool type.
 */
export interface MockTool {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  kind: "read" | "write";
  run(args: Record<string, any>): Promise<unknown>;
}

export interface MockCall {
  tool: string;
  args: Record<string, unknown>;
}

const str = (description: string) => ({ type: "string", description });
const obj = (properties: Record<string, unknown>, required: string[]) => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
});

export function mockCatalog(): { tools: MockTool[]; calls: MockCall[]; byName: Map<string, MockTool> } {
  const calls: MockCall[] = [];
  const t = (
    name: string,
    description: string,
    parameters: Record<string, unknown>,
    kind: "read" | "write",
    impl: (a: Record<string, any>) => unknown,
  ): MockTool => ({
    name,
    description,
    parameters,
    kind,
    run: async (args) => {
      calls.push({ tool: name, args });
      return impl(args);
    },
  });
  const tools: MockTool[] = [
    t("get_weather", "Get the current weather for a city: temperature in Celsius and sky conditions.", obj({ city: str("City name, e.g. Paris") }, ["city"]), "read", (a) => ({ city: a.city, temp_c: 18, sky: "sunny" })),
    t("get_forecast", "Get a multi-day weather forecast for a city.", obj({ city: str("City name"), days: { type: "integer", description: "Number of days, 1-7" } }, ["city"]), "read", (a) => ({ city: a.city, days: a.days ?? 3, outlook: "mild" })),
    t("list_events", "List calendar events between two dates.", obj({ from: str("Start date, ISO 8601"), to: str("End date, ISO 8601") }, ["from", "to"]), "read", () => ({ events: [{ title: "Standup", at: "09:30" }] })),
    t("create_event", "Create a calendar event with a title, start time and optional attendees.", obj({ title: str("Event title"), start: str("Start time, ISO 8601"), attendees: { type: "array", items: { type: "string" } } }, ["title", "start"]), "write", (a) => ({ id: "evt_1", title: a.title })),
    t("send_email", "Send an email to a recipient with a subject and body.", obj({ to: str("Recipient email address"), subject: str("Subject line"), body: str("Plain-text body") }, ["to", "subject", "body"]), "write", (a) => ({ sent: true, to: a.to })),
    t("search_emails", "Search the mailbox for messages matching a query.", obj({ query: str("Search text"), limit: { type: "integer", description: "Max results" } }, ["query"]), "read", () => ({ messages: [] })),
    t("search_contacts", "Look up a person in the address book by name.", obj({ name: str("Person's name") }, ["name"]), "read", (a) => ({ name: a.name, email: "bob@acme.com" })),
    t("get_crm_account", "Fetch a CRM account (company) record: owner, stage and open deals.", obj({ company: str("Company name") }, ["company"]), "read", (a) => ({ company: a.company, stage: "negotiation", open_deals: 2 })),
    t("update_crm_deal", "Update the stage or amount of a CRM deal.", obj({ deal_id: str("Deal id"), stage: str("New stage"), amount: { type: "number" } }, ["deal_id"]), "write", (a) => ({ deal_id: a.deal_id, updated: true })),
    t("create_ticket", "Open a support ticket with a title and description.", obj({ title: str("Ticket title"), description: str("What is wrong"), priority: { type: "string", enum: ["low", "normal", "high"] } }, ["title"]), "write", () => ({ ticket: "SUP-101" })),
    t("search_docs", "Search the internal knowledge base and return matching article titles.", obj({ query: str("Search text") }, ["query"]), "read", () => ({ articles: ["Onboarding guide"] })),
    t("get_stock_price", "Get the latest share price for a ticker symbol.", obj({ symbol: str("Ticker, e.g. AAPL") }, ["symbol"]), "read", (a) => ({ symbol: a.symbol, usd: 187.42 })),
    t("translate_text", "Translate text into a target language.", obj({ text: str("Text to translate"), target: str("Target language") }, ["text", "target"]), "read", (a) => ({ text: `[${a.target}] ${a.text}` })),
    t("set_reminder", "Set a reminder for a time with a message.", obj({ message: str("Reminder text"), at: str("When, ISO 8601") }, ["message", "at"]), "write", (a) => ({ reminder: a.message })),
  ];
  return { tools, calls, byName: new Map(tools.map((x) => [x.name, x])) };
}
