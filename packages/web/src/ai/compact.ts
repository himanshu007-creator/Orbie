import * as z from 'zod/v4';
import { TOOLS } from '@receipts/core';

export interface ChatTool {
  type: 'function';
  function: { name: string; description: string; parameters: object };
}

// Validation detail is the server's job; the model only needs names, types, enums and hints.
const STRIP = new Set([
  '$schema',
  'title',
  'additionalProperties',
  'pattern',
  'format',
  'exclusiveMinimum',
  'maximum',
  'default',
]);
// Sentences about the confirmation token are for server-side callers; the model must not even learn it exists.
const withoutToken = (d: string) => d.replace(/[^.]*confirm_token[^.]*\.?\s*/g, '').trim();
const strip = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(strip)
    : v && typeof v === 'object'
      ? Object.fromEntries(
          Object.entries(v)
            .filter(([k]) => !STRIP.has(k))
            .map(([k, x]) => [k, strip(x)]),
        )
      : v;

/** The tool registry as chat function tools, trimmed to save tokens. The model is never offered `confirm_token`. */
export const chatTools = (): ChatTool[] =>
  TOOLS.map((t) => {
    const parameters = strip(z.toJSONSchema(t.input)) as { properties?: Record<string, unknown> };
    delete parameters.properties?.confirm_token;
    return {
      type: 'function',
      function: { name: t.name, description: withoutToken(t.description).slice(0, 110), parameters },
    };
  });

// Characters over four is the usual rough token estimate, good enough to keep the budget honest.
export const estimateTokens = (x: unknown) => Math.ceil(JSON.stringify(x).length / 4);

const KEEP = ['speakable', 'plan_id', 'needs_confirmation', 'answerability', 'verdict'] as const;

/** What the model is allowed to see of a tool result. An allowlist, so a token can never leak by accident. */
export const compact = (out: object): string => {
  const o = out as Record<string, unknown>;
  const picked = Object.fromEntries(KEEP.filter((k) => k in o).map((k) => [k, o[k]]));
  const devices = Array.isArray(o.devices)
    ? (o.devices as { id: string; name: string; state: string; caps?: string[] }[])
    : undefined;
  return JSON.stringify(
    devices
      ? {
          ...picked,
          devices: devices.map((d) => `${d.id}|${d.name}|${d.state}${d.caps ? `|can ${d.caps.join(',')}` : ''}`),
        }
      : picked,
  );
};
