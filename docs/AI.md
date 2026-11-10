# AI Quick Entry (Sprint 6)

## Start with mock mode

`AI_PROVIDER=mock` is the default, including when the variable is absent. Start the usual local database and app with `pnpm db:up` and `pnpm dev`, then open a journal date. Enter Polish or English text such as `Zjadłem 150 g ryżu i 100 g kurczaka. Pobiegłem 5 km w 30 min.` or `Ate 100 g banana. Played tennis for 60 minutes.` Click **Analyze** to get an editable draft. Change quantities, units, nutrient totals, times, or activity details; remove any unwanted entry. Click **Approve and save** to persist the remaining entries. Analysis alone writes nothing to PostgreSQL.

The mock is a small deterministic parser and illustrative food table for rice, chicken, banana, apple, and oats in grams. Its nutritional figures are **estimates** for the full consumed quantity and should be checked against a label. Other foods keep nutrients `null`; complete every required meal value before approval. The mock is for workflow testing, not a nutrition reference or general language model. It recognizes common meal, running, tennis, gym, and bodyweight phrases, but will miss some phrasing. No unmentioned entry is created.

## Data and validation flow

1. The browser sends only the typed text and selected `YYYY-MM-DD` date to a Server Action. Input is limited to 3–2000 characters. The provider returns a structured draft with up to five meals and five activities, plus assumptions, warnings, clarification needs, and any explicit date found in the text.
2. `AI_PROVIDER=mock` uses local code. `AI_PROVIDER=openai` uses the official JavaScript SDK's Responses API with `responses.parse` and `zodTextFormat`. The model schema requires every field; unknown facts are `null`. Only the entered text and selected date are sent to OpenAI. The request uses `store: false`, a 12-second timeout, a 3000-output-token cap, and zero automatic retries.
3. The returned draft is untrusted. A second Zod boundary checks its shape before display. The user edits or removes proposals in the browser. Dates mentioned in text are shown as warnings and never silently replace the selected journal date.
4. On **Approve and save**, the server validates the entire edited draft again, converts local times using the configured IANA timezone, and applies the existing meal/activity Zod schemas. Missing meal nutrients, invalid units or decimals, and nonexistent or ambiguous daylight-saving times block saving. The journal service resolves the local user and creates all selected entries in one Prisma transaction. A failure rolls back the batch. The service uses the same create helpers as manual forms.

Drafts and conversations are not stored in PostgreSQL. Nutrient values remain totals for the *entire consumed quantity*; approval never multiplies saved nutrients by quantity or derives calories from macros. The browser disables duplicate approval while a request is pending. A lost response after a successful commit can still lead to a duplicate if approval is retried: durable idempotency would require a database key, which is outside this sprint.

## Enable OpenAI later

Real API use requires an explicit decision to switch modes. Create or use an OpenAI API project, confirm its access and billing/credit status, then place a project key in the ignored local `.env` file as `OPENAI_API_KEY=...`. Set `AI_PROVIDER=openai` there and restart the app. Keep the key server-side; never prefix it with `NEXT_PUBLIC_`, add it to source, or commit `.env`. `OPENAI_MODEL` defaults to `gpt-5.4-mini`, which [OpenAI Docs lists as supporting Responses and Structured Outputs](https://developers.openai.com/api/docs/models/gpt-5.4-mini). Check current model access and pricing before enabling it. The provider does not fall back to a paid model from mock mode, and tests/build/startup make no live calls.

The API uses its own project credentials and usage accounting. ChatGPT and signed-in Codex usage do not by themselves give this app an API key. Eligible ChatGPT Pro or Business users may be able to claim API credits for a linked API organization; that benefit must be activated and does not change the app's need for a project key. See [OpenAI API credits for ChatGPT subscribers](https://developers.openai.com/api/docs/guides/chatgpt-api-credits) and [API keys and service accounts](https://developers.openai.com/api/docs/guides/api-keys).

The integration follows [OpenAI Structured Outputs guidance](https://developers.openai.com/api/docs/guides/structured-outputs) and the [official JavaScript SDK setup](https://developers.openai.com/api/docs/libraries). Errors for invalid keys, unavailable models, quota/rate limits, timeouts, and malformed or incomplete responses are returned as user-facing messages without logging secrets.
