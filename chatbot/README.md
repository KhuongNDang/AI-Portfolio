# The portfolio chatbot in Dify

The chat bubble appears on every page once the Dify app is public. To show it, put the token from Dify's embed code in `config/_default/params.toml` under `[dify]`. The bubble itself is in `layouts/partials/extend-footer.html`.

The posts in `content/posts` and the project pages in `content/projects` are what the chatbot knows. When a change to them reaches `main`, the workflow [Sync posts to Dify](../.github/workflows/sync-dify.yaml) sends new and edited pages to a Dify knowledge base and removes deleted ones.

- `sync-posts.ts`: the sync. Each `##` section becomes one passage, with the page's title and address added. The page's summary goes into the first passage. A "Source" section is left out.
- `prompt.md`: the chatbot's instructions in Dify.
- `test-questions.md`: questions for comparing settings.

The workflow needs two repository secrets: `DIFY_API_KEY` (a knowledge base API key) and `DIFY_DATASET_ID` (the ID after `/datasets/` in the knowledge base's address).

Run the tests with `node --test chatbot/sync-posts.test.ts` (Node.js 24).
