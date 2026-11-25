import { z } from "zod";
import {
  directProtocolVersion,
  type DirectCommands,
  type DirectStatus,
  commandTextLimit,
  commandPositionLimit,
} from "./directProtocol";
const text = z.string().max(8192);
const id = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const position = z.number().finite().nonnegative().max(commandPositionLimit);
const version = z.number().int().min(5).max(directProtocolVersion).optional();
// Unversioned/5–8 snapshots are the supported legacy read contract. The host
// remains authoritative for whether a command from an older client is accepted.
const statusSchema = z.object({
  protocolVersion: version,
  hostRevision: id.optional(),
  mode: z.enum(["app", "provider"]),
  pairing: z
    .object({ url: text, expiresAt: z.union([text, id]) })
    .nullable()
    .default(null),
  pending: z
    .object({ id: text, name: text, code: text })
    .nullable()
    .default(null),
  paired: z.boolean().default(false),
  phoneName: text.optional(),
  phones: z
    .array(
      z.object({
        id: text,
        name: text,
        connected: z.boolean(),
        lastSeen: id.nullable(),
        lastUsed: id,
      }),
    )
    .max(8)
    .optional(),
  title: text.optional(),
  notice: text.optional(),
  fields: z
    .array(z.object({ id: text, label: text, type: text }))
    .max(128)
    .optional(),
  playback: z
    .object({
      playing: z.boolean(),
      time: position,
      duration: position,
      muted: z.boolean(),
    })
    .nullable()
    .optional(),
  nowPlaying: z
    .object({
      title: text,
      poster: text.nullable().default(null),
      type: z.enum(["movie", "tv"]),
      season: id.nullable().optional(),
      episode: id.nullable().optional(),
      episodeTitle: text.nullable().optional(),
      hasNext: z.boolean(),
    })
    .nullable()
    .optional(),
  device: z
    .object({
      volume: z
        .object({ level: position, max: position, muted: z.boolean() })
        .nullable()
        .optional(),
      canPowerOff: z.boolean().optional(),
    })
    .nullable()
    .optional(),
});
const commandSchema = z.object({
  id,
  type: text,
  key: text.nullish().transform((value) => value ?? undefined),
  fieldId: text.nullish().transform((value) => value ?? undefined),
  text: z
    .string()
    .max(commandTextLimit)
    .nullish()
    .transform((value) => value ?? undefined),
  count: id.nullish().transform((value) => value ?? undefined),
  direction: z
    .enum(["next", "previous"])
    .nullish()
    .transform((value) => value ?? undefined),
  delta: z
    .number()
    .finite()
    .min(-commandPositionLimit)
    .max(commandPositionLimit)
    .nullish()
    .transform((value) => value ?? undefined),
  position: position
    .nullable()
    .nullish()
    .transform((value) => value ?? undefined),
  dx: z
    .number()
    .finite()
    .min(-4096)
    .max(4096)
    .nullish()
    .transform((value) => value ?? undefined),
  dy: z
    .number()
    .finite()
    .min(-4096)
    .max(4096)
    .nullish()
    .transform((value) => value ?? undefined),
  restart: z
    .boolean()
    .nullish()
    .transform((value) => value ?? undefined),
  action: z
    .enum([
      "play",
      "open",
      "up",
      "down",
      "mute",
      "off",
      "follow",
      "unfollow",
      "watched",
      "unwatched",
    ])
    .nullish()
    .transform((value) => value ?? undefined),
  titleType: z
    .enum(["movie", "tv"])
    .nullish()
    .transform((value) => value ?? undefined),
  titleId: id.nullish().transform((value) => value ?? undefined),
  season: id.nullish().transform((value) => value ?? undefined),
  episode: id.nullish().transform((value) => value ?? undefined),
});
const commandsSchema = z.object({
  protocolVersion: version,
  commands: z.array(commandSchema).max(128),
  paired: z.boolean(),
  hostRevision: id.optional(),
});
function checked<T>(schema: z.ZodType<T>, value: unknown): T {
  const decoded = schema.safeParse(value);
  if (!decoded.success)
    throw Error(
      "The TV returned incompatible connection data. Reload or update the app.",
    );
  return decoded.data;
}
export function decodeDirectStatus(value: unknown): DirectStatus {
  return checked(statusSchema, value);
}
export function decodeDirectCommands(value: unknown): DirectCommands {
  return checked(commandsSchema, value);
}
export const pairingRequestSchema = z.object({
  requestId: text.min(1),
  requestToken: text.min(1),
  confirmationCode: text.min(1),
});
export const pairingStatusSchema = z.object({
  status: z.enum(["pending", "approved", "rejected", "expired", "revoked"]),
  token: text.nullable().optional(),
});
