from __future__ import annotations

import asyncio
import json
import os
import re
import shutil
import signal
import tempfile
import time
import uuid
from pathlib import Path
from typing import Any

from aiohttp import web

APP_DIR = Path(__file__).resolve().parent
ENGINE_ROOT = Path(os.environ.get("DEOB_ROOT", "/opt/luraph"))
ENGINE_BIN = Path(os.environ.get("DEOB_BIN", ENGINE_ROOT / "src/native/target/release/luraph-deob"))
LUAU_BIN = Path(os.environ.get("LUAU_BIN", ENGINE_ROOT / "src/bin/linux-x86_64/luau"))
LUAU_AST_BIN = Path(os.environ.get("LUAU_AST_BIN", ENGINE_ROOT / "src/bin/linux-x86_64/luau-ast"))
PORT = int(os.environ.get("PORT", "10000"))
MAX_INPUT = int(float(os.environ.get("MAX_UPLOAD_MB", "10")) * 1024 * 1024)
MAX_OUTPUT = int(float(os.environ.get("MAX_OUTPUT_MB", "10")) * 1024 * 1024)
JOB_TIMEOUT = max(30, int(os.environ.get("JOB_TIMEOUT_SECONDS", "600")))
MAX_WAITING = max(1, int(os.environ.get("MAX_WAITING_JOBS", "5")))
RESULT_TTL = 10 * 60

WORKERS = asyncio.Semaphore(1)
STATE_LOCK = asyncio.Lock()
LIVE_JOBS = 0
RESULTS: dict[str, tuple[bytes, float, dict[str, Any]]] = {}

INDEX_HTML = r'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#090a0e">
<title>Sttar Deobfuscator</title>
<style>
:root{color-scheme:dark;--bg:#090a0e;--panel:#11131a;--panel2:#0c0e14;--line:#242735;--text:#f0f1f6;--muted:#8b91a3;--accent:#8b7cff;--accent2:#6b5ce7;--green:#64d99b;--yellow:#f1c76b;--red:#ff777f}
*{box-sizing:border-box}body{margin:0;min-height:100vh;background:radial-gradient(900px 450px at 50% -170px,rgba(91,76,207,.25),transparent 70%),var(--bg);color:var(--text);font:14px/1.55 Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}
main{width:min(900px,100%);margin:0 auto;padding:40px 18px 64px}.top{display:flex;align-items:center;gap:12px;margin-bottom:27px}.mark{width:42px;height:42px;border:1px solid #393354;border-radius:13px;display:grid;place-items:center;background:linear-gradient(145deg,#252044,#14131e);color:#c9c2ff;font-weight:800;font-size:20px;box-shadow:0 8px 28px #0005}.brand{font-size:12px;letter-spacing:.18em;color:#bcb5ff;font-weight:750}.subbrand{font-size:12px;color:var(--muted);margin-top:2px}.hero{margin:0 0 22px}.hero h1{font-size:clamp(29px,7vw,42px);line-height:1.1;letter-spacing:-.045em;margin:0;font-weight:780}.hero p{margin:10px 0 0;color:var(--muted);max-width:640px}.card{background:linear-gradient(180deg,rgba(20,22,31,.98),rgba(15,17,24,.98));border:1px solid var(--line);border-radius:17px;padding:19px;margin:14px 0;box-shadow:0 15px 50px #0002}.cardhead{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px}.cardhead strong{font-size:14px}.tag{border:1px solid #343149;background:#191729;color:#bdb6ff;padding:4px 8px;border-radius:999px;font-size:11px;font-weight:650}.drop{display:block;padding:27px 15px;border:1px dashed #45435a;border-radius:13px;text-align:center;background:var(--panel2);cursor:pointer;transition:.16s}.drop.over,.drop:hover{border-color:var(--accent);background:#151425}.uploadicon{width:42px;height:42px;margin:0 auto 10px;display:grid;place-items:center;border-radius:12px;background:#201d36;color:#c4bcff;font-size:20px}.drop b{display:block;font-size:14px}.drop span{display:block;color:var(--muted);font-size:12px;margin-top:4px}.drop input{display:none}.filebar{display:flex;align-items:center;gap:10px;margin-top:13px;padding:10px 12px;border:1px solid var(--line);border-radius:11px;background:#0d0f15;min-width:0}.fileicon{width:34px;height:34px;flex:none;display:grid;place-items:center;border-radius:9px;background:#1a1d29;color:#b9b3ff;font-size:11px;font-weight:800}.fileinfo{min-width:0;flex:1}.filename{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:650;font-size:12px}.filesize{color:var(--muted);font-size:11px}.remove{border:0;background:transparent;color:var(--muted);font-size:18px;padding:4px 7px;cursor:pointer}.actions{display:flex;align-items:center;gap:10px;margin-top:15px}.hint{color:var(--muted);font-size:11px;flex:1}button{border:0;border-radius:10px;padding:11px 16px;font:700 13px/1.2 system-ui,sans-serif;cursor:pointer;transition:.15s}button:disabled{opacity:.4;cursor:not-allowed}.primary{background:linear-gradient(135deg,var(--accent),var(--accent2));color:white;box-shadow:0 8px 22px #6558d933}.primary:not(:disabled):hover{filter:brightness(1.1);transform:translateY(-1px)}.secondary{background:#1b1d27;color:#d5d7e0;border:1px solid #343746}.progresshead{display:flex;align-items:center;justify-content:space-between;gap:12px}.status{font-size:14px;font-weight:700}.elapsed{font:12px ui-monospace,monospace;color:var(--muted)}.version{display:inline-flex;align-items:center;gap:7px;margin-top:8px;color:var(--muted);font-size:12px}.dot{width:7px;height:7px;border-radius:50%;background:var(--accent)}.steps{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:17px 0 13px}.step{border-top:2px solid #292c38;padding-top:8px;color:#747a8b;font-size:11px}.step.active{border-color:var(--accent);color:#e3e1ff}.step.done{border-color:var(--green);color:#c5efd9}.console{background:#090b10;border:1px solid #232633;border-radius:11px;padding:12px;height:205px;overflow:auto;font:11px/1.7 ui-monospace,SFMono-Regular,Consolas,monospace;color:#aeb6ca;white-space:pre-wrap;word-break:break-word}.logline{display:block}.logline:first-child{color:#c7c1ff}.resultline{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.resulttitle{font-weight:750}.resultmeta{font-size:11px;color:var(--muted);margin-top:2px}.notice{border:1px solid #51452d;background:#211d14;color:#e8cf9b;border-radius:10px;padding:10px 12px;font-size:12px;margin:13px 0}.notice.good{border-color:#28513e;background:#102018;color:#b0ebc8}.preview{margin:12px 0 0;background:#090b10;border:1px solid #232633;border-radius:11px;padding:13px;max-height:310px;overflow:auto;color:#cbd2e4;font:11px/1.65 ui-monospace,monospace;white-space:pre}.hidden{display:none!important}.footer{margin:20px 4px 0;color:#686f81;font-size:11px;display:flex;justify-content:space-between;gap:14px;flex-wrap:wrap}.footer a{color:#a29aff;text-decoration:none}.footer a:hover{text-decoration:underline}
@media(max-width:560px){main{padding:24px 13px 40px}.card{padding:14px;border-radius:14px}.actions{align-items:stretch;flex-direction:column}.actions button{width:100%}.hint{text-align:center}.steps{gap:6px}.step{font-size:10px}.console{height:180px}.resultline{align-items:flex-start}.top{margin-bottom:22px}}
</style>
</head>
<body>
<main>
  <div class="top"><div class="mark">S</div><div><div class="brand">STTAR TOOLS</div><div class="subbrand">Lua / Luau analysis workspace</div></div></div>
  <header class="hero"><h1>Sttar Deobfuscator</h1><p>Upload a protected Lua script. The engine detects the Luraph format, runs the recovery pipeline, and prepares a text download.</p><p style="font-size:12px">Linux engine targets: Luraph v14, v15 and v15.1. v15.2 is not verified on this server.</p></header>

  <section class="card">
    <div class="cardhead"><strong>Source file</strong><span class="tag">AUTO DETECT</span></div>
    <label class="drop" id="drop"><div class="uploadicon">↑</div><b>Drop your script here</b><span>or tap to browse · .lua, .luau, .txt · up to 10 MB</span><input id="file" type="file" accept=".lua,.luau,.txt,text/plain"></label>
    <div id="filebar" class="filebar hidden"><div class="fileicon">LUA</div><div class="fileinfo"><div id="filename" class="filename"></div><div id="filesize" class="filesize"></div></div><button class="remove" id="remove" aria-label="Remove file">×</button></div>
    <div class="actions"><span class="hint">Use scripts you own or are authorized to analyze.</span><button id="go" class="primary" disabled>Deobfuscate <span aria-hidden="true">↗</span></button></div>
  </section>

  <section class="card hidden" id="live">
    <div class="progresshead"><div id="status" class="status" aria-live="polite">Preparing job…</div><div id="elapsed" class="elapsed">0s</div></div>
    <div class="version"><span class="dot"></span><span id="version">Waiting for version detection</span></div>
    <div class="steps"><div class="step" id="s0">01 · Detect & capture</div><div class="step" id="s1">02 · Lift VM</div><div class="step" id="s2">03 · Write output</div></div>
    <div class="console" id="console" aria-live="polite"></div>
  </section>

  <section class="card hidden" id="result">
    <div class="resultline"><div><div id="resulttitle" class="resulttitle">Deobfuscation finished</div><div id="resultmeta" class="resultmeta"></div></div><a id="download" href="#" class="primary" style="text-decoration:none;padding:10px 14px;border-radius:10px;font-size:12px">Download .txt ↓</a></div>
    <div id="notice" class="notice good"></div>
    <pre id="preview" class="preview"></pre>
  </section>
  <div class="footer"><span>Sttar Deobfuscator · Render</span><span>Results are temporary and expire automatically.</span></div>
</main>
<script>
const $=id=>document.getElementById(id);let selected=null,busy=false,start=0,clock=null;
const stageIds=['s0','s1','s2'];
function fmt(n){return n<1024?`${n} B`:n<1048576?`${(n/1024).toFixed(1)} KB`:`${(n/1048576).toFixed(2)} MB`}
function updateButton(){$('go').disabled=busy||!selected}
function choose(f){if(!f)return;const ext=(f.name.split('.').pop()||'').toLowerCase();if(!['lua','luau','txt'].includes(ext)){$('status').textContent='Unsupported file type';$('live').classList.remove('hidden');return}if(f.size>10*1024*1024){$('status').textContent='File is larger than 10 MB';$('live').classList.remove('hidden');return}selected=f;$('filename').textContent=f.name;$('filesize').textContent=fmt(f.size);$('filebar').classList.remove('hidden');$('drop').classList.add('hidden');$('live').classList.add('hidden');$('result').classList.add('hidden');updateButton()}
function resetFile(){selected=null;$('file').value='';$('filebar').classList.add('hidden');$('drop').classList.remove('hidden');updateButton()}
$('file').addEventListener('change',e=>choose(e.target.files[0]));$('remove').onclick=resetFile;
for(const name of ['dragover','dragleave','drop'])$('drop').addEventListener(name,e=>{e.preventDefault();if(name==='dragover')$('drop').classList.add('over');if(name==='dragleave')$('drop').classList.remove('over');if(name==='drop'){$('drop').classList.remove('over');choose(e.dataTransfer.files[0])}});
function appendLog(line){const node=document.createElement('span');node.className='logline';node.textContent=line;$('console').appendChild(node);while($('console').childNodes.length>350)$('console').firstChild.remove();$('console').scrollTop=$('console').scrollHeight}
function step(n){stageIds.forEach((id,i)=>$(id).className='step '+(i<n?'done':i===n?'active':''))}
function finishTimer(){busy=false;clearInterval(clock);updateButton()}
function event(e){if(e.type==='queued')$('status').textContent='Waiting for an available worker…';if(e.type==='detect'){ $('version').textContent=e.version||'Luraph format detected'; appendLog('Version detection: '+(e.version||'automatic signature detection'));}if(e.type==='stage'){const p=Number(e.phase)||0;step(Math.max(0,Math.min(2,p)));$('status').textContent=(e.label||['Capturing protected program','Lifting virtual machine','Writing recovered source'][p]||'Working…')+(e.round!=null?' · round '+e.round:'')}if(e.type==='log')appendLog(e.line||'');if(e.type==='beat'){$('elapsed').textContent=Math.floor((Date.now()-start)/1000)+'s'}if(e.type==='error'){$('status').textContent='Deobfuscation stopped';appendLog('ERROR: '+(e.message||'Unknown error'));finishTimer()}if(e.type==='done'){step(3);finishTimer();$('status').textContent='Finished';$('resulttitle').textContent=e.partial?'Partial recovery':'Deobfuscation complete';$('resultmeta').textContent=`${fmt(e.bytes||0)} output · ${Number(e.seconds||0).toFixed(1)}s`+(e.functions!=null?` · ${e.functions} functions`:'');$('notice').textContent=e.message||'Output is ready.';$('notice').className='notice '+(e.partial?'':'good');$('preview').textContent=e.preview||'No text preview available.';$('download').href='/download/'+encodeURIComponent(e.job_id);$('result').classList.remove('hidden');$('result').scrollIntoView({behavior:'smooth',block:'start'})}}
$('go').onclick=async()=>{if(!selected||busy)return;busy=true;updateButton();$('live').classList.remove('hidden');$('result').classList.add('hidden');$('console').textContent='';$('version').textContent='Detecting Luraph version…';$('status').textContent='Uploading source…';step(0);start=Date.now();$('elapsed').textContent='0s';clock=setInterval(()=>$('elapsed').textContent=Math.floor((Date.now()-start)/1000)+'s',500);try{const res=await fetch('/api/deobfuscate',{method:'POST',headers:{'X-Filename':encodeURIComponent(selected.name)},body:selected});if(!res.ok){const msg=await res.text();event({type:'error',message:msg||`Request failed (${res.status})`});return}const reader=res.body.pipeThrough(new TextDecoderStream()).getReader();let carry='';for(;;){const{value,done}=await reader.read();if(done)break;const rows=(carry+value).split('\n');carry=rows.pop();for(const row of rows){if(!row.trim())continue;try{event(JSON.parse(row))}catch{appendLog(row)}}}if(carry.trim()){try{event(JSON.parse(carry))}catch{appendLog(carry)}}if(busy)event({type:'error',message:'The server closed the stream before returning a result.'})}catch(err){event({type:'error',message:'Could not reach the processing server. Try again.'})}};
</script>
</body>
</html>'''


def detect_version(source: bytes) -> str:
    head = source[:65536].decode("utf-8", errors="ignore")
    match = re.search(r"Luraph\s+Obfuscator\s+v(\d+(?:\.\d+)?)", head, re.IGNORECASE)
    if match:
        return f"Luraph v{match.group(1)}"
    if "Luraph" in head[:3000]:
        return "Luraph (version inferred by engine)"
    if "setmetatable({[" in head and "bit32" in head[:16000]:
        return "Luraph VM signature (headerless)"
    return "Automatic engine detection"


def safe_filename(value: str) -> str:
    value = value.split("/", 1)[0].split("\\", 1)[-1]
    value = re.sub(r"[^A-Za-z0-9._ -]", "_", value).strip(" .")
    return value[:100] or "script.lua"


def strip_ansi(value: str) -> str:
    return re.sub(r"\x1b\[[0-?]*[ -/]*[@-~]", "", value)


def stage_for(line: str) -> tuple[int, str] | None:
    value = line.lower()
    if any(word in value for word in ("trace", "captur", "detect", "instrument")):
        return 0, "Capturing and decrypting the Luraph payload"
    if any(word in value for word in ("devirt", "lift", "function", "constant round")):
        return 1, "Lifting virtual machine functions"
    if any(word in value for word in ("write", "output", "result", "finish", "done")):
        return 2, "Preparing the recovered source"
    return None


async def cleanup_results() -> None:
    cutoff = time.time() - RESULT_TTL
    expired = [key for key, (_, created, _) in RESULTS.items() if created < cutoff]
    for key in expired:
        RESULTS.pop(key, None)
    while len(RESULTS) > 3:
        oldest = min(RESULTS, key=lambda key: RESULTS[key][1])
        RESULTS.pop(oldest, None)


async def index(_: web.Request) -> web.Response:
    return web.Response(text=INDEX_HTML, content_type="text/html", charset="utf-8")


async def health(_: web.Request) -> web.Response:
    engine_ok = ENGINE_BIN.is_file() and LUAU_BIN.is_file() and LUAU_AST_BIN.is_file()
    return web.json_response({"status": "ok" if engine_ok else "degraded", "engine": engine_ok}, status=200 if engine_ok else 503)


async def download(request: web.Request) -> web.Response:
    await cleanup_results()
    key = request.match_info["job_id"]
    stored = RESULTS.get(key)
    if not stored:
        raise web.HTTPNotFound(text="This download has expired. Run the deobfuscator again.")
    content, _, meta = stored
    return web.Response(
        body=content,
        content_type="text/plain",
        headers={
            "Content-Disposition": 'attachment; filename="Sttar-Deobfuscated.txt"',
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


async def deobfuscate(request: web.Request) -> web.StreamResponse:
    global LIVE_JOBS
    filename = safe_filename(request.headers.get("X-Filename", "script.lua"))
    extension = Path(filename).suffix.lower()
    if extension not in {".lua", ".luau", ".txt"}:
        raise web.HTTPUnsupportedMediaType(text="Only .lua, .luau and .txt files are accepted.")
    source = await request.read()
    if not source:
        raise web.HTTPBadRequest(text="The uploaded file is empty.")
    if len(source) > MAX_INPUT:
        raise web.HTTPRequestEntityTooLarge(max_size=MAX_INPUT, actual_size=len(source))
    if b"\x00" in source:
        raise web.HTTPUnsupportedMediaType(text="Binary files are not supported. Upload a text Lua/Luau file.")
    if not ENGINE_BIN.is_file():
        raise web.HTTPServiceUnavailable(text="The deobfuscation engine is not installed on this server.")

    forwarded = request.headers.get("X-Forwarded-For", "").split(",")[0].strip()
    visitor = forwarded or request.remote or "unknown"
    async with STATE_LOCK:
        if LIVE_JOBS >= MAX_WAITING:
            raise web.HTTPTooManyRequests(text="The job queue is full. Try again in a moment.")
        LIVE_JOBS += 1

    response = web.StreamResponse(
        status=200,
        headers={
            "Content-Type": "application/x-ndjson; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
            "X-Accel-Buffering": "no",
        },
    )
    try:
        await response.prepare(request)
    except ConnectionResetError:
        async with STATE_LOCK:
            LIVE_JOBS = max(0, LIVE_JOBS - 1)
        return response

    async def emit(payload: dict[str, Any]) -> None:
        await response.write((json.dumps(payload, ensure_ascii=False) + "\n").encode("utf-8"))

    started = time.monotonic()
    proc: asyncio.subprocess.Process | None = None
    engine_stats: dict[str, Any] = {}
    try:
        await emit({"type": "queued", "filename": filename})
        await emit({"type": "detect", "version": detect_version(source)})
        async with WORKERS:
            await emit({"type": "stage", "phase": 0, "label": "Starting isolated analysis"})
            with tempfile.TemporaryDirectory(prefix="sttar-deob-") as folder:
                work = Path(folder)
                source_path = work / "input.lua"
                output_path = work / "Sttar-Deobfuscated.lua"
                source_path.write_bytes(source)

                env = os.environ.copy()
                env.update({
                    "DEOB_ROOT": str(ENGINE_ROOT),
                    "LUAU_BIN": str(LUAU_BIN),
                    "LUAU_AST_BIN": str(LUAU_AST_BIN),
                    "TMPDIR": str(work),
                    "HOME": str(work),
                    "NO_COLOR": "1",
                })
                command = [
                    str(ENGINE_BIN), str(source_path), "-o", str(output_path), "--json", "--verbose",
                    "--timeout", str(min(JOB_TIMEOUT, 180)),
                    "--max-runs", "12",
                ]
                await emit({"type": "log", "line": "Starting the Luraph analysis engine…"})
                proc = await asyncio.create_subprocess_exec(
                    *command,
                    cwd=str(ENGINE_ROOT),
                    env=env,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.STDOUT,
                    start_new_session=True,
                )
                current_stage = 0
                last_beat = time.monotonic()
                deadline = time.monotonic() + JOB_TIMEOUT
                while True:
                    if time.monotonic() >= deadline:
                        try:
                            os.killpg(proc.pid, signal.SIGKILL)
                        except ProcessLookupError:
                            pass
                        await emit({"type": "error", "message": f"Processing exceeded the {JOB_TIMEOUT}-second time limit."})
                        await response.write_eof()
                        return response
                    try:
                        line = await asyncio.wait_for(proc.stdout.readline(), timeout=min(2.0, max(0.1, deadline - time.monotonic())))
                    except asyncio.TimeoutError:
                        if time.monotonic() - last_beat >= 2:
                            await emit({"type": "beat"})
                            last_beat = time.monotonic()
                        if proc.returncode is not None:
                            break
                        continue
                    if not line:
                        break
                    text = strip_ansi(line.decode("utf-8", errors="replace")).rstrip()
                    if not text:
                        continue
                    try:
                        obj = json.loads(text)
                    except json.JSONDecodeError:
                        obj = None
                    if isinstance(obj, dict) and obj.get("event") == "start":
                        detected = str(obj.get("version") or obj.get("format") or "").strip()
                        if detected and detected.lower() not in {"unknown", "generic"}:
                            await emit({"type": "log", "line": f"Engine detected {detected} ({obj.get('format', 'Luraph')})."})
                        last_beat = time.monotonic()
                        continue
                    if isinstance(obj, dict) and obj.get("event") == "stage":
                        stage_name = str(obj.get("stage") or "").lower()
                        phase = {"capture": 0, "lift": 1, "write": 2}.get(stage_name, current_stage)
                        current_stage = max(current_stage, phase)
                        labels = {0: "Capturing and decrypting the Luraph payload", 1: "Lifting virtual machine functions", 2: "Preparing the recovered source"}
                        await emit({"type": "stage", "phase": current_stage, "label": labels.get(current_stage, "Processing"), "round": obj.get("round")})
                        last_beat = time.monotonic()
                        continue
                    if isinstance(obj, dict) and obj.get("event") == "done":
                        engine_stats.update({
                            "trace": bool(obj.get("trace")),
                            "functions": obj.get("functions"),
                            "unlifted": obj.get("unlifted"),
                        })
                        await emit({"type": "log", "line": "Engine finished its recovery pass."})
                        last_beat = time.monotonic()
                        continue
                    if isinstance(obj, dict):
                        line_text = str(obj.get("message") or obj.get("step") or obj.get("line") or obj.get("status") or text)
                    else:
                        line_text = text
                    classified = stage_for(line_text)
                    if classified and classified[0] > current_stage:
                        current_stage = classified[0]
                        await emit({"type": "stage", "phase": current_stage, "label": classified[1]})
                    await emit({"type": "log", "line": line_text[:1200]})
                    last_beat = time.monotonic()

                try:
                    return_code = await asyncio.wait_for(proc.wait(), timeout=5)
                except asyncio.TimeoutError:
                    return_code = -1
                if return_code != 0 or not output_path.is_file():
                    reason = "The engine could not produce a recovered source file. Try a supported Luraph version or a different sample."
                    await emit({"type": "error", "message": reason})
                    await response.write_eof()
                    return response
                output = output_path.read_bytes()
                if not output or len(output) > MAX_OUTPUT:
                    await emit({"type": "error", "message": "The output was empty or exceeded the server's output limit."})
                    await response.write_eof()
                    return response
                marker_count = len(re.findall(rb"error\s*\(\s*['\"]devirt:", output, flags=re.IGNORECASE))
                unlifted = engine_stats.get("unlifted")
                partial_count = max(marker_count, int(unlifted or 0))
                trace = bool(engine_stats.get("trace"))
                partial = partial_count > 0 or trace
                job_id = uuid.uuid4().hex
                await cleanup_results()
                RESULTS[job_id] = (output, time.time(), {"filename": filename, "partial": partial})
                preview = output[:12000].decode("utf-8", errors="replace")
                elapsed = time.monotonic() - started
                await emit({"type": "stage", "phase": 2, "label": "Preparing the text download"})
                await emit({
                    "type": "done",
                    "job_id": job_id,
                    "file": "Sttar-Deobfuscated.txt",
                    "bytes": len(output),
                    "seconds": elapsed,
                    "partial": partial,
                    "unlifted": partial_count,
                    "functions": engine_stats.get("functions"),
                    "trace": trace,
                    "message": (
                        "The engine could not lift the VM and produced a behaviour trace instead. Review it as diagnostic output."
                        if trace else
                        f"Partial recovery: {partial_count} unresolved VM block(s) remain. Review the output before using it."
                        if partial else "The output file is ready. Review unfamiliar code before running it."
                    ),
                    "preview": preview,
                })
                print(f"[job] {filename} | {len(source)} bytes -> {len(output)} bytes | {elapsed:.1f}s | partial={partial_count}", flush=True)
    except asyncio.CancelledError:
        if proc and proc.returncode is None:
            try:
                os.killpg(proc.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
        raise
    except Exception as exc:
        print(f"[job] failed: {type(exc).__name__}: {exc}", flush=True)
        try:
            await emit({"type": "error", "message": "The server encountered an internal processing error. Please try again."})
        except (ConnectionResetError, RuntimeError):
            pass
    finally:
        if proc and proc.returncode is None:
            try:
                os.killpg(proc.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
        async with STATE_LOCK:
            LIVE_JOBS = max(0, LIVE_JOBS - 1)
    try:
        await response.write_eof()
    except (ConnectionResetError, RuntimeError):
        pass
    return response


def create_app() -> web.Application:
    app = web.Application(client_max_size=MAX_INPUT)
    app.router.add_get("/", index)
    app.router.add_get("/health", health)
    app.router.add_post("/api/deobfuscate", deobfuscate)
    app.router.add_get("/download/{job_id}", download)
    return app


if __name__ == "__main__":
    print(f"[+] Sttar Deobfuscator listening on :{PORT}", flush=True)
    print(f"[+] Engine binary: {ENGINE_BIN}", flush=True)
    web.run_app(create_app(), host="0.0.0.0", port=PORT, access_log=None)
