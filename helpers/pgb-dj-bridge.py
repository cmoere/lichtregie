#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Forward Ableton Link or OS2L beat timing to PGB Light's local OSC input."""

import argparse
import asyncio
import ipaddress
import json
import math
import socket
import struct
from functools import partial


def osc_string(value):
    encoded = value.encode("ascii")
    return encoded + bytes(4 - len(encoded) % 4)


class TempoOutput:
    def __init__(self, port):
        self.socket = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        self.destination = ("127.0.0.1", port)

    def send(self, bpm):
        if not isinstance(bpm, (int, float)) or isinstance(bpm, bool) or not math.isfinite(bpm) or not 30 <= bpm <= 240:
            return
        self.socket.sendto(osc_string("/pgblight/tempo") + osc_string(",f") + struct.pack(">f", bpm), self.destination)
        self.socket.sendto(osc_string("/pgblight/beat") + osc_string(","), self.destination)

    def close(self):
        self.socket.close()


async def run_link(output, args):
    from aalink import Link

    link = Link(120)
    link.enabled = True
    try:
        while True:
            await link.sync(1)
            if link.num_peers or args.allow_solo:
                output.send(link.tempo)
    finally:
        link.enabled = False


async def os2l_client(reader, writer, *, output, peers):
    remote = writer.get_extra_info("peername")
    decoder = json.JSONDecoder()
    pending = ""
    try:
        if not remote or remote[0] not in peers:
            return
        while True:
            packet = await asyncio.wait_for(reader.read(2048), timeout=12)
            if not packet:
                return
            # OS2L messages use JSON and may share TCP packets or span several reads.
            # Timing fields are ASCII. Replacement keeps split user-label bytes irrelevant.
            pending += packet.decode("utf-8", errors="replace")
            if len(pending) > 8192:
                return
            while pending.strip():
                pending = pending.lstrip()
                try:
                    event, end = decoder.raw_decode(pending)
                except (ValueError, RecursionError):
                    break
                pending = pending[end:]
                if isinstance(event, dict) and event.get("evt") == "beat":
                    output.send(event.get("bpm"))
    except (asyncio.TimeoutError, ConnectionError):
        pass
    finally:
        writer.close()
        try:
            await writer.wait_closed()
        except ConnectionError:
            pass


async def run_os2l(output, args):
    address = ipaddress.IPv4Address(args.address)
    peer = ipaddress.IPv4Address(args.peer)
    if not (address.is_loopback and peer.is_loopback) and (
            address.is_loopback or peer.is_loopback or not address.is_private or not peer.is_private or
            address.is_unspecified or peer.is_unspecified or address.is_multicast or peer.is_multicast):
        raise ValueError("Choose loopback, or a specific private IPv4 address and an authorised private peer.")
    callback = partial(os2l_client, output=output, peers={str(peer)})
    server = await asyncio.start_server(callback, str(address), args.port, limit=8192, backlog=5)
    discovery = None
    async with server:
        try:
            if not args.direct:
                from zeroconf import ServiceInfo
                from zeroconf.asyncio import AsyncZeroconf

                discovery = AsyncZeroconf()
                service = ServiceInfo("_os2l._tcp.local.", "PGB Light._os2l._tcp.local.",
                                      addresses=[address.packed], port=args.port)
                await discovery.async_register_service(service, allow_name_change=True)
            print(f"OS2L timing at {address}:{args.port} · allowed peer {peer}", flush=True)
            await server.serve_forever()
        finally:
            if discovery:
                await discovery.async_close()


def port_number(text):
    number = int(text)
    if not 1024 <= number <= 65535:
        raise argparse.ArgumentTypeError("Use a port between 1024 and 65535.")
    return number


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--osc-port", type=port_number, default=49170)
    modes = parser.add_subparsers(dest="mode", required=True)
    link = modes.add_parser("link", help="Receive Ableton Link beat and tempo")
    link.add_argument("--allow-solo", action="store_true", help="Send timing even without another Link participant")
    os2l = modes.add_parser("os2l", help="Receive OS2L beat messages")
    os2l.add_argument("--address", default="127.0.0.1")
    os2l.add_argument("--peer", default="127.0.0.1")
    os2l.add_argument("--port", type=port_number, default=49171)
    os2l.add_argument("--direct", action="store_true", help="Use TCP without DNS-SD advertisement")
    args = parser.parse_args()
    output = TempoOutput(args.osc_port)
    try:
        asyncio.run(run_link(output, args) if args.mode=="link" else run_os2l(output, args))
    except KeyboardInterrupt:
        pass
    except (OSError, ImportError, ValueError) as error:
        parser.exit(1,f"{error}\n")
    finally:
        output.close()


if __name__=="__main__":
    main()
