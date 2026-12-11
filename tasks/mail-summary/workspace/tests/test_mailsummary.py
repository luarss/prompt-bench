import unittest
from email.message import EmailMessage

from mailsummary import summarize


def build_message(subject, sender, text):
    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = sender
    message.set_content(text)
    return message.as_bytes()


class TestHeaders(unittest.TestCase):
    def test_subject_and_sender(self):
        summary = summarize(build_message("Lunch on Friday", "Ada <ada@example.com>", "See you there."))
        self.assertEqual(summary["subject"], "Lunch on Friday")
        self.assertEqual(summary["sender"], "Ada <ada@example.com>")

    def test_encoded_subject_is_decoded(self):
        summary = summarize(build_message("Grüße aus Köln", "bo@example.com", "Hallo."))
        self.assertEqual(summary["subject"], "Grüße aus Köln")


if __name__ == "__main__":
    unittest.main()
