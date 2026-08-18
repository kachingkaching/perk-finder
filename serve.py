#!/usr/bin/env python3
"""Local dev server for Perk Finder.

`python3 -m http.server` sends no cache headers at all, which lets browsers hold
on to stale JavaScript modules after you edit a file — you reload, and nothing
changes. This is the same thing with `Cache-Control: no-store`, so what you see
is always what is on disk.

It also prints the address to use from your phone: this app is meant to be
opened at the till, and the phone needs the Mac's LAN address, not localhost.

    python3 serve.py [port]
"""

import os
import socket
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=HERE, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        super().end_headers()

    def log_message(self, fmt, *args):
        # Quiet: one line per request drowns out anything useful.
        if not str(args[1] if len(args) > 1 else "").startswith("2"):
            super().log_message(fmt, *args)


def lan_address():
    """The address this Mac has on the local network, or None if offline.

    No packet is actually sent — connecting a UDP socket just asks the routing
    table which interface would be used to reach the outside world.
    """
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        sock.connect(("8.8.8.8", 80))
        return sock.getsockname()[0]
    except OSError:
        return None
    finally:
        sock.close()


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8932
    print("Perk Finder on http://localhost:%d" % port)
    lan = lan_address()
    if lan:
        print("On your phone (same Wi-Fi): http://%s:%d" % (lan, port))
    ThreadingHTTPServer(("", port), Handler).serve_forever()
