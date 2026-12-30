# Journal GitHub App authentication

The existing PAT remains in use while all three GitHub App settings are absent.
The App is used once all three settings are present. Partial configuration fails closed.

Set these Supabase Edge Function secrets through the dashboard or secure CLI:
- GITHUB_JOURNAL_APP_ID
- GITHUB_JOURNAL_INSTALLATION_ID
- GITHUB_JOURNAL_PRIVATE_KEY (PEM, including header and footer)

Install the app only on atsuoebara/tree-age-map. Grant repository Contents read/write. Disable webhooks if unused. Never commit or share the private key in chat.

Deploy the function only after review and secure configuration. Test an authenticated Journal publication, confirm the repository_dispatch run succeeds and the public article returns 200. Retain the old PAT until the new path is verified. Remove the old secret and revoke the old PAT after verification. The scheduled workflow remains a fallback.

Run local tests with `node --test tests/journal-github-app.test.mjs`.
