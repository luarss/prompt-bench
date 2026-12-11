from email import message_from_bytes
from email.header import decode_header, make_header


def _decoded_header(message, name):
    value = message.get(name)
    return str(make_header(decode_header(value))) if value else ""


def summarize(raw):
    message = message_from_bytes(raw)
    return {
        "subject": _decoded_header(message, "Subject"),
        "sender": _decoded_header(message, "From"),
    }
