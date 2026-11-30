<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## LifeRelay
- AI intent parsing lives in src/lib/assistant.functions.ts (server fn, auth middleware, structured output); why: keeps key and prompt server-side.
- Confirmed actions are executed client-side in src/lib/actions.ts via RLS-protected tables; why: simple, per-user isolation by RLS.
- Speech uses browser Web Speech API (recognition + synthesis); why: zero-cost, instant; text box doubles as Wispr Flow dictation target.
- Password/PIN guard is deterministic (looksSensitive) on top of the prompt; why: privacy must not depend on the model.
- No-key local startup renders an isolated Home before auth or Cloud hooks, selected by VITE_LOCAL_PREVIEW or missing public connection settings; why: judges can open the app without secrets or access to hosted user data.
- Docker runs the pinned Bun/Node development server on port 3000 and excludes environment files from its image; why: a fresh checkout starts with one command without embedding private keys, while hosted deployment keeps its existing runtime.
