`mailsummary.summarize(raw)` takes the raw bytes of an email and returns its `subject` and
`sender`. The inbox triage tool needs two more keys in the returned dict:

- `body`: the plain text the sender wrote, as a `str` decoded with that part's charset, with
  leading and trailing whitespace stripped. `""` when there is none.
- `attachments`: a list with one `{"filename": ..., "content_type": ...}` dict per attached
  item, in the order the items appear in the message. `filename` is `None` when the item has
  no filename. `content_type` is lower case, for example `"application/pdf"`.

How to tell the parts of a message apart. A message is a tree. `multipart/*` parts are
containers: they only hold other parts, can be nested to any depth, and are never items
themselves. Every other part is a leaf, and for the leaves:

- A leaf is "attached" if it has a filename or carries `Content-Disposition: attachment`.
- `body` is the first `text/plain` leaf that is not attached.
- Any other `text/plain` or `text/html` leaf that is not attached is an alternative rendering
  of the body. Ignore it.
- Every remaining leaf is an attachment.

Keep `subject` and `sender` exactly as they are today. Use only the standard library.
Run the existing tests with `python3 -m unittest discover -s tests -t .`.
