from email import message_from_bytes
from email.header import decode_header, make_header

BODY_ALTERNATIVE_TYPES = ("text/plain", "text/html")


def _decoded_header(message, name):
    value = message.get(name)
    return str(make_header(decode_header(value))) if value else ""


def _leaf_parts(part):
    if part.get_content_maintype() != "multipart":
        yield part
        return
    children = part.get_payload()
    if not isinstance(children, list):
        return
    for child in children:
        yield from _leaf_parts(child)


def _is_attached(part):
    return part.get_filename() is not None or part.get_content_disposition() == "attachment"


def _decoded_text(part):
    payload = part.get_payload(decode=True)
    if not isinstance(payload, bytes):
        return ""
    return payload.decode(part.get_content_charset() or "utf-8", errors="replace").strip()


def summarize(raw):
    message = message_from_bytes(raw)
    body = None
    attachments = []
    for part in _leaf_parts(message):
        content_type = part.get_content_type()
        if content_type in BODY_ALTERNATIVE_TYPES and not _is_attached(part):
            if content_type == "text/plain" and body is None:
                body = _decoded_text(part)
            continue
        attachments.append({"filename": part.get_filename(), "content_type": content_type})
    return {
        "subject": _decoded_header(message, "Subject"),
        "sender": _decoded_header(message, "From"),
        "body": body or "",
        "attachments": attachments,
    }
