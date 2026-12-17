"""GNOME-only, opt-in single-screen portal for one approved pointer click.
Adapted from Opensky app/gnome-portal.py (MIT, see third-party/opensky.LICENSE).
No keyboard, restore tokens, shortcuts, command execution or persisted grants.
"""
import json
import os
import sys
import time

import gi

gi.require_version("Gst", "1.0")
gi.require_version("GstVideo", "1.0")
from gi.repository import Gio, GLib, Gst, GstVideo  # noqa: E402

PORTAL = "org.freedesktop.portal.Desktop"
PATH = "/org/freedesktop/portal/desktop"
REMOTE = "org.freedesktop.portal.RemoteDesktop"
CAST = "org.freedesktop.portal.ScreenCast"
IDLE = "org.gnome.Mutter.IdleMonitor"
POINTER = 2
MONITOR = 1
CURSOR_METADATA = 4
V = GLib.Variant


class Activity:
    """Tell the person's input apart from ours.

    GNOME reports how long ago any input arrived, including input we sent. If
    the newest input is later than our own, the person did it. Pointer movement
    is left to Opensky's distance check, so a bumped mouse doesn't count as a
    key press. The pointer position arrives with the next screen frame, so wait
    for it before deciding.
    """

    MARGIN = 0.03
    WAIT = 0.09
    RECENT = 0.5

    def __init__(self):
        self.sent = self.quiet = self.moved = 0.0
        self.touched = -1.0
        self.pending = None

    def settle(self, now, seconds):
        self.quiet = now + seconds
        self.pending = None
        self.touched = -1.0

    def update(self, now, idle):
        latest = now - idle
        if latest > self.sent + self.MARGIN and latest > self.quiet:
            if self.pending is None and latest > self.touched + self.MARGIN:
                self.pending = latest
        if self.pending is not None and now - self.pending >= self.WAIT:
            if self.moved < self.pending - self.WAIT:
                self.touched = max(self.pending, latest)
            self.pending = None

    def active(self, now):
        return self.touched > 0 and now - self.touched < self.RECENT


class Desktop:
    def __init__(self, loop, emit):
        self.loop = loop
        self.emit = emit
        self.bus = Gio.bus_get_sync(Gio.BusType.SESSION)
        self.activity = Activity()
        self.session = self.pipeline = self.sample = None
        self.cursor = self.target = None
        self.observed = self.requested = 0
        self.count = 0
        self.waiting = None
        self.stopping = False

    def call(self, interface, method, args, fds=False):
        if fds:
            return self.bus.call_with_unix_fd_list_sync(
                PORTAL, PATH, interface, method, args, None, 0, 5000, None, None
            )
        return self.bus.call_sync(
            PORTAL, PATH, interface, method, args, None, 0, 5000, None
        )

    def request(self, interface, method, signature, args, options, done, fail):
        """Send a portal request. The reply arrives later as a signal."""
        self.count += 1
        token = "ilmoa%d_%d" % (os.getpid(), self.count)
        sender = self.bus.get_unique_name()[1:].replace(".", "_")
        path = "%s/request/%s/%s" % (PATH, sender, token)

        def response(_bus, _sender, _path, _interface, _signal, params):
            self.bus.signal_unsubscribe(subscription)
            self.waiting = None
            code, results = params.unpack()
            if self.stopping:
                self.session = results.get("session_handle", self.session)
                self.finish()
            elif code == 0:
                try:
                    done(results)
                except Exception:
                    fail()
            else:
                fail()

        subscription = self.bus.signal_subscribe(
            PORTAL,
            "org.freedesktop.portal.Request",
            "Response",
            path,
            None,
            0,
            response,
        )
        options = dict(options, handle_token=V("s", token))
        try:
            self.call(interface, method, V(signature, (*args, options)))
            self.waiting = path
        except GLib.Error:
            self.bus.signal_unsubscribe(subscription)
            raise

    def stop(self):
        """Close the session before exiting.

        Exiting while GNOME is still setting a session up can leave it open and
        use up the saved permission, so give it a moment to reply. No reply means
        GNOME is asking the person. Withdraw the question.
        """
        if self.stopping:
            return
        self.stopping = True
        if self.waiting:
            GLib.timeout_add(500, self.finish)
        else:
            self.finish()

    def finish(self):
        for path, kind in ((self.waiting, "Request"), (self.session, "Session")):
            if path:
                try:
                    self.bus.call_sync(
                        PORTAL,
                        path,
                        "org.freedesktop.portal." + kind,
                        "Close",
                        None,
                        None,
                        0,
                        1000,
                        None,
                    )
                except GLib.Error:
                    pass  # It already ended.
        self.waiting = self.session = None
        self.loop.quit()
        return False

    def start(self, done, fail):
        def created(results):
            self.session = results["session_handle"]
            self.bus.signal_subscribe(
                PORTAL,
                "org.freedesktop.portal.Session",
                "Closed",
                self.session,
                None,
                0,
                lambda *_: self.closed(),
            )
            options = {"types": V("u", POINTER)}
            self.request(
                REMOTE,
                "SelectDevices",
                "(oa{sv})",
                (self.session,),
                options,
                devices,
                fail,
            )

        def devices(_results):
            self.request(
                CAST,
                "SelectSources",
                "(oa{sv})",
                (self.session,),
                {
                    "types": V("u", MONITOR),
                    "multiple": V("b", False),
                    "cursor_mode": V("u", CURSOR_METADATA),
                },
                sources,
                fail,
            )

        def sources(_results):
            self.request(
                REMOTE, "Start", "(osa{sv})", (self.session, ""), {}, started, fail
            )

        def started(results):
            if results.get("devices", 0) != POINTER or len(results.get("streams", [])) != 1:
                raise RuntimeError(
                    "Turn on “Allow Remote Interaction” and choose a display "
                    "when GNOME asks."
                )
            self.node, properties = results["streams"][0]
            self.origin = properties.get("position", (0, 0))
            self.size = properties.get("logical_size") or properties["size"]
            self.idle()  # Refuse input without Mutter activity information.
            self.play()
            self.first_frame(
                time.monotonic() + 5,
                lambda: done({"monitor": {
                    "x": self.origin[0], "y": self.origin[1],
                    "width": self.size[0], "height": self.size[1],
                }}),
                fail,
            )
            GLib.timeout_add(40, self.poll)

        self.request(
            REMOTE,
            "CreateSession",
            "(a{sv})",
            (),
            {"session_handle_token": V("s", "ilmoa%d" % os.getpid())},
            created,
            fail,
        )

    def play(self):
        reply, fds = self.call(
            CAST, "OpenPipeWireRemote", V("(oa{sv})", (self.session, {})), fds=True
        )
        fd = fds.get(reply.unpack()[0])
        self.pipeline = Gst.parse_launch(
            "pipewiresrc fd=%d path=%d always-copy=true ! "
            "video/x-raw,format=(string){BGRx,BGRA},max-framerate=30/1 ! "
            "appsink name=screen max-buffers=1 drop=true sync=false "
            "emit-signals=true" % (fd, self.node)
        )
        sink = self.pipeline.get_by_name("screen")
        sink.connect("new-sample", self.received)
        bus = self.pipeline.get_bus()
        bus.add_signal_watch()
        bus.connect("message::error", lambda *_: self.closed())
        self.pipeline.set_state(Gst.State.PLAYING)

    def received(self, sink):
        sample = sink.emit("pull-sample")
        GLib.idle_add(self.update, sample, time.monotonic())
        return Gst.FlowReturn.OK

    def update(self, sample, received):
        data = sample.get_buffer()
        # Cursor-only updates must not replace the last screen image.
        if data.get_size():
            self.sample = sample
        meta = GstVideo.buffer_get_video_region_of_interest_meta_id(data, 0)
        if meta:
            self.observed = received
            caps = sample.get_caps().get_structure(0)
            # Frames use physical pixels. Input uses logical coordinates.
            point = (
                self.origin[0] + meta.x * self.size[0] / caps.get_value("width"),
                self.origin[1] + meta.y * self.size[1] / caps.get_value("height"),
            )
            if point != self.cursor:
                ours = self.target and all(
                    abs(a - b) <= 2 for a, b in zip(point, self.target)
                )
                if not ours:
                    self.activity.moved = time.monotonic()
                self.cursor = point
        return False

    def first_frame(self, deadline, done, fail):
        def ready():
            if self.stopping:
                return False
            if self.sample:
                done()
            elif time.monotonic() > deadline:
                fail()
            else:
                return True
            return False

        GLib.timeout_add(15, ready)

    def idle(self):
        reply = self.bus.call_sync(
            IDLE,
            "/org/gnome/Mutter/IdleMonitor/Core",
            IDLE,
            "GetIdletime",
            None,
            None,
            0,
            1000,
            None,
        )
        return reply.unpack()[0] / 1000

    def poll(self):
        try:
            idle = self.idle()
        except GLib.Error:
            self.closed()
            return False
        self.activity.update(time.monotonic(), idle)
        return True

    def closed(self):
        if not self.stopping:
            self.emit({"event": "closed"})
            self.session = None
            self.stop()

    def notify(self, method, signature, *args):
        self.call(REMOTE, method, V(signature, (self.session, {}, *args)))
        self.activity.sent = time.monotonic()

    # Commands

    def frame(self, _message):
        caps = self.sample.get_caps().get_structure(0)
        width, height = caps.get_value("width"), caps.get_value("height")
        data = self.sample.get_buffer()
        if width * height > 16_800_000:
            raise RuntimeError("Display too large.")
        payload = data.extract_dup(0, data.get_size())
        if len(payload) < width * height * 4 or len(payload) % height:
            raise RuntimeError("Invalid GNOME screen frame.")
        stride = len(payload) // height
        if stride != width * 4:
            payload = b"".join(
                payload[y * stride : y * stride + width * 4] for y in range(height)
            )
        return {"width": width, "height": height}, payload

    def settle(self, message):
        # After a review, only discard input up to the approval itself.
        if self.cursor is None:
            raise RuntimeError("No cursor metadata.")
        self.activity.settle(time.monotonic(), 0)
        self.activity.moved = 0
        self.settled = time.monotonic()

    def move(self, message):
        if self.activity.moved > self.settled or self.activity.active(time.monotonic()) or self.idle() < 0.20:
            raise RuntimeError("User input.")
        x, y = message["x"], message["y"]
        if not (0 < x-self.origin[0] < self.size[0]-1 and 0 < y-self.origin[1] < self.size[1]-1):
            raise RuntimeError("Point outside the chosen display.")
        self.target = (x, y)
        self.notify(
            "NotifyPointerMotionAbsolute",
            "(oa{sv}udd)",
            self.node,
            float(x - self.origin[0]),
            float(y - self.origin[1]),
        )
        self.requested = time.monotonic()

    def confirmed(self, target):
        return (
            not self.stopping
            and self.cursor is not None
            and self.observed > self.requested
            and tuple(round(value) for value in self.cursor) == target
        )

    def after_move(self, message, done, fail):
        self.move(message)
        target = self.target
        deadline = self.requested + 0.35

        def check():
            if self.stopping:
                return False
            if self.confirmed(target):
                done()
                return False
            if time.monotonic() >= deadline:
                fail()
                return False
            return True

        # Keep the GLib loop free for Stop and incoming cursor metadata.
        GLib.timeout_add(8, check)

    def click(self, message):
        if not self.confirmed((message["x"], message["y"])):
            raise RuntimeError("Paused. The pointer moved off target.")
        if self.activity.active(time.monotonic()) or self.activity.moved > self.settled:
            raise RuntimeError("User input.")
        for state in (1, 0):
            self.notify("NotifyPointerButton", "(oa{sv}iu)", 0x110, state)
        self.target = self.cursor = None


COMMANDS = ("frame", "settle", "move", "click")


def main():
    Gst.init(None)
    loop = GLib.MainLoop()
    out = sys.stdout.buffer

    def emit(message, payload=b""):
        if payload:
            message["bytes"] = len(payload)
        out.write(json.dumps(message).encode() + b"\n")
        out.write(payload)
        out.flush()

    desktop = Desktop(loop, emit)

    def handle(message):
        number, name = message["id"], message["op"]
        if desktop.stopping:
            return

        def fail():
            emit({"id": number, "error": True})

        try:
            if name == "start":
                desktop.start(
                    lambda result: emit({"id": number, **result}),
                    fail,
                )
                return
            if name not in COMMANDS or not desktop.sample:
                raise RuntimeError("Screen sharing has not started.")
            if name == "move":
                desktop.after_move(message, lambda: emit({"id": number}), fail)
                return
            result = getattr(desktop, name)(message)
            payload = b""
            if isinstance(result, tuple):
                result, payload = result
            emit({"id": number, **(result or {})}, payload)
        except Exception:
            fail()

    pending = bytearray()

    def read(fd, _condition):
        data = os.read(fd, 65536)
        if not data:
            desktop.stop()
            return False
        pending.extend(data)
        while b"\n" in pending:
            line, _, rest = bytes(pending).partition(b"\n")
            pending[:] = rest
            handle(json.loads(line))
        return True

    GLib.io_add_watch(
        0, GLib.PRIORITY_DEFAULT, GLib.IOCondition.IN | GLib.IOCondition.HUP, read
    )
    loop.run()
    if desktop.pipeline:
        desktop.pipeline.set_state(Gst.State.NULL)


if __name__ == "__main__":
    main()
