"""Use a longer timeout when the live photo service is involved."""


def configure(page):
    page.set_default_timeout(15000)
