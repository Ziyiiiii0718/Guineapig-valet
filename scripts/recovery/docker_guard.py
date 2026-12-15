"""Constrain port creation by the pinned CLI; never log Docker arguments/env."""

import os
import re
import sys


def guarded_args(args, project, network, unpublished_db=False):
    if not re.fullmatch(r"pv-recovery-[a-f0-9]{24}", project):
        raise ValueError("Invalid recovery project")
    if args[0:1] not in (["create"], ["run"]):
        return args
    # The pinned CLI uses separate -p/--name/--network arguments. Fail closed
    # on alternate publishing syntax, rather than attempting a general parser.
    if any(
        a == "-P"
        or a == "--publish-all"
        or a.startswith("--publish=")
        or (a.startswith("-p") and a != "-p")
        for a in args
    ):
        raise ValueError("Unreviewed Docker publication syntax")
    if "-p" not in args and "--publish" not in args:
        return args

    def option(key):
        if args.count(key) != 1:
            raise ValueError("Missing unique Docker ownership option")
        return args[args.index(key) + 1]

    name = option("--name")
    if option("--network") != network:
        raise ValueError("Unreviewed Docker network")
    expected = {
        "supabase_db_" + project: "55482:5432",
        "supabase_kong_" + project: "55481:8000",
    }
    if name not in expected:
        raise ValueError("Unreviewed published service")
    result = []
    i = 0
    count = 0
    while i < len(args):
        if args[i] in ("-p", "--publish"):
            if args[i + 1] != expected[name] or count:
                raise ValueError("Unreviewed Docker port mapping")
            count += 1
            if not (unpublished_db and name == "supabase_db_" + project):
                result.extend(["-p", "127.0.0.1:" + args[i + 1]])
            i += 2
        else:
            result.append(args[i])
            i += 1
    return result


if __name__ == "__main__":
    try:
        args = guarded_args(
            sys.argv[1:],
            os.environ["PV_RECOVERY_PROJECT"],
            os.environ["PV_RECOVERY_NETWORK"],
            os.environ.get("PV_RECOVERY_UNPUBLISHED_DB") == "1",
        )
        binary = os.environ["PV_RECOVERY_DOCKER"]
        if not os.path.isabs(binary):
            raise ValueError("Docker executable must be absolute")
    except (ValueError, KeyError, IndexError) as exc:
        # Fixed local diagnostics only; never persist argv or environment values.
        from pathlib import Path

        Path(os.environ["PV_RECOVERY_AUDIT"]).write_text(
            str(exc) if isinstance(exc, ValueError) else "Malformed invocation"
        )
        sys.exit("Recovery Docker invocation refused")
    os.execv(binary, [binary, *args])
