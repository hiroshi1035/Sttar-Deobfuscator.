FROM node:22-bookworm-slim AS node
FROM python:3.12-slim-bookworm
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates lua5.1 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
RUN node /usr/local/lib/node_modules/npm/bin/npm-cli.js install --no-audit --no-fund luaparse@0.3.1 acorn@8.19.2 js-beautify@2.0.3

# Engines galing GitHub, naka-pin sa commit na na-check
ARG REPO=https://github.com/ferdiayri640-oss/Some-shit.git
ARG REPO_SHA=4b0d30510608f747e3a6f88d9a799811aa3db189
ARG PD_SHA=dbcc0a2a27b5a6bdd0385d8966b74f55eaf4f313

RUN git clone --filter=blob:none --no-checkout "$REPO" /tmp/src \
 && cd /tmp/src \
 && git sparse-checkout set Deobfuscators/WeAreDevs-Deobfuscator Deobfuscators/25ms Deobfuscators/jay "Deobfuscators/Obfuscator io" Deobfuscators/Hercules Deobfuscators/Luast Deobfuscators/MoonSec/V2 Deobfuscators/LuauVMP Deobfuscators/ExFuscator \
 && git checkout -q "$REPO_SHA" \
 && mv Deobfuscators /app/engines \
 && rm -f /app/engines/25ms/httplog2.lua \
 && git clone -q https://github.com/prostone4/Prometheus-Deobfuscator.git /tmp/pd \
 && git -C /tmp/pd checkout -q "$PD_SHA" \
 && cp /tmp/pd/src/lua/tokens.js /app/engines/WeAreDevs-Deobfuscator/src/lua/ \
 && cp /tmp/pd/src/steps/06-proxy.js /app/engines/WeAreDevs-Deobfuscator/src/steps/ \
 && mv "/app/engines/Obfuscator io/src/utills" "/app/engines/Obfuscator io/src/utils" \
 && rm -rf /tmp/src /tmp/pd && chmod -R a+rX /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY bot.py .
RUN chmod a+r bot.py
CMD ["python", "-u", "bot.py"]
