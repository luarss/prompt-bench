import unittest
from email.message import EmailMessage
from email.mime.application import MIMEApplication
from email.mime.image import MIMEImage
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

from mailsummary import summarize

PDF_BYTES = b"%PDF-1.4 fake"
PNG_BYTES = b"\x89PNG\r\n\x1a\n fake"


def plain_message(text, subject="Report", sender="ada@example.com"):
    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = sender
    message.set_content(text)
    return message


def forwarded_message_with_pdf():
    inner = plain_message("Text of the forwarded message.", subject="Original", sender="carol@example.com")
    inner.add_attachment(PDF_BYTES, maintype="application", subtype="pdf", filename="inner.pdf")
    return inner


def named(part, filename):
    part.add_header("Content-Disposition", "attachment", filename=filename)
    return part


class TestHeadersUnchanged(unittest.TestCase):
    def test_subject_and_sender_still_returned(self):
        summary = summarize(plain_message("Hi.", subject="Grüße aus Köln", sender="Bo <bo@example.com>").as_bytes())
        self.assertEqual(summary["subject"], "Grüße aus Köln")
        self.assertEqual(summary["sender"], "Bo <bo@example.com>")


class TestBody(unittest.TestCase):
    def test_single_part_plain_message(self):
        summary = summarize(plain_message("  Just text.\n\n").as_bytes())
        self.assertEqual(summary["body"], "Just text.")
        self.assertEqual(summary["attachments"], [])

    def test_body_is_decoded_with_its_charset(self):
        message = MIMEText("Grüße aus Köln", "plain", "iso-8859-1")
        self.assertEqual(summarize(message.as_bytes())["body"], "Grüße aus Köln")

    def test_base64_utf8_body(self):
        message = MIMEText("価格は ¥500 です", "plain", "utf-8")
        self.assertEqual(summarize(message.as_bytes())["body"], "価格は ¥500 です")

    def test_html_only_message_has_empty_body_and_no_attachments(self):
        message = MIMEText("<p>Hello</p>", "html", "utf-8")
        summary = summarize(message.as_bytes())
        self.assertEqual(summary["body"], "")
        self.assertEqual(summary["attachments"], [])

    def test_plain_and_html_alternatives(self):
        message = plain_message("Plain version.")
        message.add_alternative("<p>HTML version.</p>", subtype="html")
        summary = summarize(message.as_bytes())
        self.assertEqual(summary["body"], "Plain version.")
        self.assertEqual(summary["attachments"], [])

    def test_first_unattached_plain_part_wins(self):
        message = MIMEMultipart("mixed")
        message.attach(MIMEText("First.", "plain", "utf-8"))
        message.attach(MIMEText("Second.", "plain", "utf-8"))
        summary = summarize(message.as_bytes())
        self.assertEqual(summary["body"], "First.")
        self.assertEqual(summary["attachments"], [])


class TestAttachments(unittest.TestCase):
    def test_one_pdf(self):
        message = plain_message("See attached.")
        message.add_attachment(PDF_BYTES, maintype="application", subtype="pdf", filename="report.pdf")
        summary = summarize(message.as_bytes())
        self.assertEqual(summary["body"], "See attached.")
        self.assertEqual(summary["attachments"], [{"filename": "report.pdf", "content_type": "application/pdf"}])

    def test_attachments_in_nested_containers_keep_message_order(self):
        message = MIMEMultipart("mixed")
        alternatives = MIMEMultipart("alternative")
        alternatives.attach(MIMEText("Plain version.", "plain", "utf-8"))
        alternatives.attach(MIMEText("<p>HTML version.</p>", "html", "utf-8"))
        message.attach(alternatives)
        bundle = MIMEMultipart("mixed")
        bundle.attach(named(MIMEImage(PNG_BYTES, "png"), "chart.png"))
        bundle.attach(named(MIMEText("a,b\n1,2\n", "csv", "utf-8"), "data.csv"))
        message.attach(bundle)
        message.attach(named(MIMEApplication(PDF_BYTES, "pdf"), "last.pdf"))
        summary = summarize(message.as_bytes())
        self.assertEqual(summary["body"], "Plain version.")
        self.assertEqual(
            summary["attachments"],
            [
                {"filename": "chart.png", "content_type": "image/png"},
                {"filename": "data.csv", "content_type": "text/csv"},
                {"filename": "last.pdf", "content_type": "application/pdf"},
            ],
        )

    def test_plain_text_file_with_a_filename_is_an_attachment(self):
        message = MIMEMultipart("mixed")
        message.attach(named(MIMEText("meeting notes", "plain", "utf-8"), "notes.txt"))
        message.attach(MIMEText("The real body.", "plain", "utf-8"))
        summary = summarize(message.as_bytes())
        self.assertEqual(summary["body"], "The real body.")
        self.assertEqual(summary["attachments"], [{"filename": "notes.txt", "content_type": "text/plain"}])

    def test_attachment_disposition_without_filename(self):
        message = MIMEMultipart("mixed")
        message.attach(MIMEText("Body.", "plain", "utf-8"))
        log = MIMEText("log line", "plain", "utf-8")
        log.add_header("Content-Disposition", "attachment")
        message.attach(log)
        summary = summarize(message.as_bytes())
        self.assertEqual(summary["body"], "Body.")
        self.assertEqual(summary["attachments"], [{"filename": None, "content_type": "text/plain"}])

    def test_inline_image_without_filename_is_an_attachment(self):
        message = MIMEMultipart("related")
        message.attach(MIMEText("<p><img src='cid:logo'></p>", "html", "utf-8"))
        image = MIMEImage(PNG_BYTES, "png")
        image.add_header("Content-Disposition", "inline")
        image.add_header("Content-ID", "<logo>")
        message.attach(image)
        summary = summarize(message.as_bytes())
        self.assertEqual(summary["body"], "")
        self.assertEqual(summary["attachments"], [{"filename": None, "content_type": "image/png"}])

    def test_content_type_is_lower_case(self):
        message = MIMEMultipart("mixed")
        message.attach(MIMEText("Body.", "plain", "utf-8"))
        part = MIMEApplication(PDF_BYTES, "pdf")
        part.replace_header("Content-Type", "Application/PDF")
        message.attach(named(part, "upper.pdf"))
        self.assertEqual(
            summarize(message.as_bytes())["attachments"],
            [{"filename": "upper.pdf", "content_type": "application/pdf"}],
        )


class TestAttachedMessages(unittest.TestCase):
    def test_attached_message_is_one_attachment(self):
        message = plain_message("Forwarding this to you.")
        message.add_attachment(forwarded_message_with_pdf(), filename="original.eml")
        summary = summarize(message.as_bytes())
        self.assertEqual(summary["body"], "Forwarding this to you.")
        self.assertEqual(summary["attachments"], [{"filename": "original.eml", "content_type": "message/rfc822"}])

    def test_attached_message_without_filename(self):
        message = plain_message("FYI.")
        message.add_attachment(forwarded_message_with_pdf())
        self.assertEqual(
            summarize(message.as_bytes())["attachments"],
            [{"filename": None, "content_type": "message/rfc822"}],
        )

    def test_text_inside_an_attached_message_is_not_the_body(self):
        message = EmailMessage()
        message["Subject"] = "Fwd"
        message["From"] = "ada@example.com"
        message.make_mixed()
        message.add_attachment(forwarded_message_with_pdf(), filename="original.eml")
        summary = summarize(message.as_bytes())
        self.assertEqual(summary["body"], "")
        self.assertEqual(summary["attachments"], [{"filename": "original.eml", "content_type": "message/rfc822"}])

    def test_attached_message_between_other_attachments(self):
        message = plain_message("Three things attached.")
        message.add_attachment(PDF_BYTES, maintype="application", subtype="pdf", filename="first.pdf")
        message.add_attachment(forwarded_message_with_pdf(), filename="original.eml")
        message.add_attachment(PNG_BYTES, maintype="image", subtype="png", filename="last.png")
        self.assertEqual(
            summarize(message.as_bytes())["attachments"],
            [
                {"filename": "first.pdf", "content_type": "application/pdf"},
                {"filename": "original.eml", "content_type": "message/rfc822"},
                {"filename": "last.png", "content_type": "image/png"},
            ],
        )


if __name__ == "__main__":
    unittest.main()
