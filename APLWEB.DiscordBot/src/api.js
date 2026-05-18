import { config } from "./config.js";

export async function apiGet(path) {
  const response = await fetch(`${config.apiBaseUrl}${path}`, {
    headers: {
      "X-Bot-Key": config.apiKey
    }
  });

  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const message = body?.message ?? `${response.status} ${response.statusText}`;
    throw new Error(`API GET ${path} failed: ${message}`);
  }

  return body;
}

export async function apiPost(path, payload) {
  const response = await fetch(`${config.apiBaseUrl}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Bot-Key": config.apiKey
    },
    body: JSON.stringify(payload)
  });

  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const message = body?.message ?? `${response.status} ${response.statusText}`;
    throw new Error(`API POST ${path} failed: ${message}`);
  }

  return body;
}

export async function apiPut(path, payload) {
  const response = await fetch(`${config.apiBaseUrl}${path}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      "X-Bot-Key": config.apiKey
    },
    body: JSON.stringify(payload)
  });

  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const message = body?.message ?? `${response.status} ${response.statusText}`;
    throw new Error(`API PUT ${path} failed: ${message}`);
  }

  return body;
}
