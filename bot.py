import asyncio, io, os, shutil, signal, sys, tempfile, time
from pathlib import Path

import discord
from aiohttp import web
from discord import app_commands

APP = Path(__file__).resolve().parent
ENG = Path(os.environ.get("ENGINES_DIR", APP / "engines"))
NODE_MODULES = os.environ.get("NODE_PATH", str(APP / "node_modules"))
MAX_IN = 1024 * 1024
MAX_OUT = 8 * 1024 * 1024
TIMEOUT = 90
COOLDOWN = 20
ENGINE_UID = 65534  # "nobody": engines can't read the bot's token


def node(script, *args, sandbox=True):
    cmd = ["node", "--max-old-space-size=256"]
    if sandbox:  # no child processes, writes only inside the job folder
        cmd += ["--permission", "--allow-fs-read=*", "--allow-fs-write={work}"]
    return cmd + [str(ENG / script), *args]


def py(script, *args):
    return [sys.executable, str(ENG / script), *args]


# key: (label, input suffix, output name, command)
ENGINES = {
    "prometheus": ("Prometheus / WeAreDevs", ".lua", "out.lua",
                   node("WeAreDevs-Deobfuscator/bot-adapter.js", "{in}", "{out}")),
    "25ms": ("25ms", ".lua", "out.lua", node("25ms/Prometheus25/adapter.js", "{in}", "{out}")),
    "jay": ("Jayfuscator", ".lua", "out.lua",
            node("jay/deobf.js", "{in}", "-o", "{out}", sandbox=False)),
    "obfio": ("obfuscator.io (JavaScript)", ".js", "out.js",
              node("Obfuscator io/src/cli.js", "{in}", "-o", "{out}")),
    "hercules": ("Hercules (partial)", ".lua", "out.lua",
                 py("Hercules/hercules/deobfhercules.py", "{in}", "{out}")),
    "luast": ("Luast (experimental)", ".lua", "out.lua",
              py("Luast/deobfuscator/bot_adapter.py", "{in}", "{out}")),
    "moonsec2": ("MoonSec V2 (experimental)", ".lua", "out.lua",
                 py("MoonSec/V2/discord_adapter.py", "{in}", "{out}")),
    "moonveil": ("MoonVeil (experimental)", ".lua", "result.deobf.lua",
                 [sys.executable, "-m", "luauvmp", "deobf", "{in}", "-o", "{work}/result"]),
    "exfuscator": ("ExFuscator (experimental)", ".lua", "out.lua",
                   py("ExFuscator/bot_dispatch.py", "{in}", "-o", "{out}")),
}


def limits():
    import resource
    resource.setrlimit(resource.RLIMIT_CPU, (TIMEOUT, TIMEOUT))
    resource.setrlimit(resource.RLIMIT_FSIZE, (32 * 1024 * 1024,) * 2)


async def run_engine(key: str, data: bytes):
    """Returns (output bytes or None, message)."""
    _, suffix, out_name, template = ENGINES[key]
    if data.startswith(b"\x1b") or b"\x00" in data:
        return None, "Text source lang ang tinatanggap, hindi bytecode/binary."
    work = Path(tempfile.mkdtemp(prefix="job-")).resolve()
    try:
        src, out = work / f"input{suffix}", work / out_name
        src.write_bytes(data)
        drop = {}
        if os.geteuid() == 0:
            os.chown(work, ENGINE_UID, ENGINE_UID)
            os.chown(src, ENGINE_UID, ENGINE_UID)
            drop = dict(user=ENGINE_UID, group=ENGINE_UID, extra_groups=[])
        cmd = [a.replace("{in}", str(src)).replace("{out}", str(out)).replace("{work}", str(work))
               for a in template]
        env = {  # clean environment: no DISCORD_TOKEN
            "PATH": os.environ.get("PATH", "/usr/local/bin:/usr/bin:/bin"),
            "HOME": str(work), "TMPDIR": str(work), "NODE_PATH": NODE_MODULES,
            "LUA_BIN": "lua5.1", "PYTHONDONTWRITEBYTECODE": "1",
            "PYTHONPATH": os.pathsep.join([str(ENG / "LuauVMP"), str(ENG / "Luast/deobfuscator")]),
        }
        with open(work / "log.txt", "wb") as log:
            proc = await asyncio.create_subprocess_exec(
                *cmd, cwd=work, env=env, stdout=log, stderr=log,
                start_new_session=True, preexec_fn=limits, **drop)
            try:
                code = await asyncio.wait_for(proc.wait(), TIMEOUT)
            except asyncio.TimeoutError:
                return None, f"Timeout ({TIMEOUT}s)."
            finally:
                try:
                    os.killpg(proc.pid, signal.SIGKILL)
                except (ProcessLookupError, PermissionError):
                    pass

        def read(path):
            if path.is_file() and not path.is_symlink() and 0 < path.stat().st_size <= MAX_OUT:
                return path.read_bytes()

        result = read(out)
        if result is None:
            strings = read(Path(f"{out}.strings.txt"))  # jay fallback
            if strings:
                return strings, "Hindi na-recover ang source; strings lang ang nakuha."
            print(f"[{key}] exit={code}", (work / "log.txt").read_text(errors="replace")[-500:])
            return None, "Hindi ma-deobf. Baka mali ang engine o hindi suportado ang version."
        head = result[:600].lower()
        note = "⚠️ Partial lang." if b"partial" in head else "Tapos. Di garantisadong tatakbo o eksakto ang output."
        return result, note
    finally:
        shutil.rmtree(work, ignore_errors=True)


intents = discord.Intents.default()
client = discord.Client(intents=intents)
tree = app_commands.CommandTree(client)
jobs = asyncio.Semaphore(1)  # one at a time: Render free has 512 MB
last_use: dict[int, float] = {}


@tree.command(name="deobf", description="Deobfuscate ng script")
@app_commands.describe(engine="Anong obfuscator", file="Script file (.lua/.luau/.txt/.js)")
@app_commands.choices(engine=[app_commands.Choice(name=v[0], value=k) for k, v in ENGINES.items()])
async def deobf(interaction: discord.Interaction, engine: app_commands.Choice[str], file: discord.Attachment):
    if file.size > MAX_IN:
        return await interaction.response.send_message("Max 1 MB lang.", ephemeral=True)
    now = time.monotonic()
    wait = COOLDOWN - (now - last_use.get(interaction.user.id, -COOLDOWN))
    if wait > 0:
        return await interaction.response.send_message(f"Wait {wait:.0f}s pa.", ephemeral=True)
    last_use[interaction.user.id] = now
    await interaction.response.defer(thinking=True, ephemeral=True)
    try:
        async with jobs:
            result, note = await run_engine(engine.value, await file.read())
    except Exception as exc:
        print("job error:", type(exc).__name__, exc)
        result, note = None, "May error sa bot, check ang Render logs."
    if result is None:
        return await interaction.followup.send(f"❌ {note}", ephemeral=True)
    ext = "txt" if "strings lang" in note else ENGINES[engine.value][2].rsplit(".", 1)[-1]
    await interaction.followup.send(
        note, file=discord.File(io.BytesIO(result), f"deobf_{engine.value}.{ext}"), ephemeral=True)


@client.event
async def setup_hook():
    await tree.sync()


@client.event
async def on_ready():
    print("Logged in as", client.user)


async def health(_):
    ok = client.is_ready() and not client.is_closed()
    return web.json_response({"status": "ok" if ok else "starting"}, status=200 if ok else 503)


async def main():
    token = os.environ.get("DISCORD_TOKEN")
    if not token:
        sys.exit("Walang DISCORD_TOKEN. I-set sa Render > Environment.")
    discord.utils.setup_logging()
    app = web.Application()
    app.router.add_get("/health", health)
    app.router.add_get("/", health)
    runner = web.AppRunner(app, access_log=None)
    await runner.setup()
    await web.TCPSite(runner, "0.0.0.0", int(os.environ.get("PORT", 10000))).start()
    async with client:
        await client.start(token)


if __name__ == "__main__":
    asyncio.run(main())
