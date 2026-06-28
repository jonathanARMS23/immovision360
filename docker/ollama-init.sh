#!/bin/sh
set -e

export OLLAMA_HOST=http://ollama:11434

echo "[ollama-init] Waiting for Ollama to be ready..."
until ollama list > /dev/null 2>&1; do
  sleep 3
done
echo "[ollama-init] Ollama ready."

pull_if_missing() {
  MODEL=$1
  if ollama list 2>/dev/null | grep -q "^${MODEL%:*}"; then
    echo "[ollama-init] $MODEL already present, skipping."
  else
    echo "[ollama-init] Pulling $MODEL..."
    ollama pull "$MODEL"
    echo "[ollama-init] $MODEL done."
  fi
}

pull_if_missing "qwen2:latest"
pull_if_missing "llama3:latest"
pull_if_missing "deepseek-r1:7b"

echo "[ollama-init] All models ready."
