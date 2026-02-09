# @petroglyph/quarry

Content Pre-processing and Curation for the Petroglyph Framework.

- Reads content from different sources/inboxes using adapters (see `@petroglyph/quarry-fs` and `@petroglyph/quarry-mail`).
- Sends it to LLM to analyse it and format it using `@segha/catalog` schemas.
- Writes the outputs in a designated inbox folder in the vault
- Fully customizable

## Adapters

`@petroglyph/quarry-fs`: Listen to FileSystem folders
`@petroglyph/quarry-mail`: Listen to Email inboxes
